/**
 * Browser side of POST /api/chat/stream (see lib/server/ai/chat-stream.ts).
 * Reads server-sent events (`data: {json}` lines) and reports text as it arrives.
 */
import { announceSignedOut } from "@/lib/signed-out";

export interface ChatStreamInput {
  content: string;
  conversationId?: string;
  tone?: string;
  attachments?: Array<{ url: string; name: string; mimeType: string }>;
}

type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "waiting" }
  | { type: "done"; conversationId: string; usedBackup?: boolean }
  | { type: "error"; message: string };

export class ChatStreamUnavailableError extends Error {}

/** Resolves with the conversation id once the reply is fully saved; rejects with a user-safe message. */
export async function streamChatMessage(
  input: ChatStreamInput,
  onText: (fullTextSoFar: string) => void,
  signal?: AbortSignal,
  onWaiting?: () => void,
): Promise<{ conversationId: string; usedBackup: boolean }> {
  const response = await fetch("/api/chat/stream", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    signal: signal ?? null,
  });
  if (response.status === 404 || response.status === 405) throw new ChatStreamUnavailableError();
  if (response.status === 401) announceSignedOut();
  if (!response.ok || !response.body) {
    let message = "Couldn't send that message. Try again.";
    try {
      const json = (await response.json()) as { message?: string };
      if (json.message) message = json.message;
    } catch {
      // keep the generic message
    }
    throw new Error(message);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let conversationId: string | undefined;
  let usedBackup = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf("\n");
    while (newline !== -1) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf("\n");
      if (!line.startsWith("data:")) continue; // blank separators and ": connected" comments
      const event = JSON.parse(line.slice(5)) as StreamEvent;
      if (event.type === "delta") {
        text += event.text;
        onText(text);
      } else if (event.type === "waiting") {
        onWaiting?.();
      } else if (event.type === "error") {
        throw new Error(event.message);
      } else {
        conversationId = event.conversationId;
        usedBackup = event.usedBackup === true;
      }
    }
  }
  if (!conversationId)
    throw new Error("The reply was interrupted. Refresh to see if it was saved.");
  return { conversationId, usedBackup };
}
