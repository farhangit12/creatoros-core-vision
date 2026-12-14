import { auth } from "@/lib/auth";
import { InsufficientCreditsError, DailyCreditCapExceededError } from "@/lib/server/credits";
import { FeatureNotAvailableError } from "@/lib/plan-features";
import { GenerationCancelledError } from "@/lib/ai/providers/types";
import { logger } from "@/lib/server/logger";
import { runChatTurn, sendMessageSchema } from "./chat";

/**
 * POST /api/chat/stream -- same turn as the `sendChatMessage` server fn, but
 * the reply is streamed as server-sent events (text/event-stream, which Vercel
 * does not compress or buffer), one JSON payload per `data:` line:
 *   {"type":"delta","text":"..."} ... then {"type":"done","conversationId":"..."}
 *   or {"type":"error","message":"..."} (also if it fails before any text).
 * Deny by default: signed-in user required; the user is derived from the
 * session, never from the body.
 * Stop: when the browser disconnects, the model call is aborted, nothing is
 * saved for the reply and no credits are charged (credits are only taken
 * after a completed reply is stored).
 */
const MAX_BODY_BYTES = 64 * 1024;

function json(status: number, message: string): Response {
  return new Response(JSON.stringify({ message }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const GENERIC_MESSAGE = "Couldn't send that message. Try again.";

/** Only these carry text that is safe and useful to show the user; anything else is generic. */
function userFacingMessage(error: unknown): string {
  if (
    error instanceof InsufficientCreditsError ||
    error instanceof DailyCreditCapExceededError ||
    error instanceof FeatureNotAvailableError ||
    (error instanceof Error &&
      (error.message.startsWith("Too many requests") || error.message === "Conversation not found."))
  ) {
    return error.message;
  }
  return GENERIC_MESSAGE;
}

export async function handleChatStream(request: Request, requestId: string): Promise<Response> {
  if (request.method !== "POST") return json(405, "Method not allowed.");
  // CSRF: a browser always sends Origin on cross-site POSTs.
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return json(403, "Forbidden.");

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return json(401, "Not authenticated.");
  const userId = session.user.id;

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json(413, "Message too large.");
  let parsed;
  try {
    parsed = sendMessageSchema.safeParse(JSON.parse(raw));
  } catch {
    return json(400, "Invalid request.");
  }
  if (!parsed.success) return json(400, parsed.error.issues[0]?.message ?? "Invalid request.");

  const encoder = new TextEncoder();
  const abort = new AbortController();
  let open = true;
  request.signal.addEventListener("abort", () => abort.abort(), { once: true });
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: Record<string, unknown>) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          open = false;
        }
      };
      // Opens the stream right away so proxies flush headers before the model replies.
      controller.enqueue(encoder.encode(": connected\n\n"));
      try {
        const result = await runChatTurn(userId, parsed.data, (text) => send({ type: "delta", text }), abort.signal);
        send({ type: "done", conversationId: result.conversationId });
      } catch (error) {
        if (error instanceof GenerationCancelledError) {
          logger.info("streaming chat turn stopped by user", { requestId });
          return;
        }
        const message = userFacingMessage(error);
        // Expected failures (credits, plan, rate limit) are not bugs: log only, don't alert.
        if (message === GENERIC_MESSAGE) logger.error("streaming chat turn failed", { requestId, userId }, error);
        else logger.warn("streaming chat turn rejected", { requestId, userId });
        send({ type: "error", message });
      } finally {
        if (open) controller.close();
      }
    },
    cancel() {
      // Client pressed Stop / closed the tab: stop the model call.
      open = false;
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
