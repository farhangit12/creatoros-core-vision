import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const h = vi.hoisted(() => ({
  getSession: vi.fn(),
  runChatTurn: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: h.getSession } } }));
vi.mock("@/lib/server/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/server/credits", () => ({
  InsufficientCreditsError: class InsufficientCreditsError extends Error {},
  DailyCreditCapExceededError: class DailyCreditCapExceededError extends Error {},
}));
vi.mock("@/lib/plan-features", () => ({ FeatureNotAvailableError: class FeatureNotAvailableError extends Error {} }));
vi.mock("./chat", () => ({
  runChatTurn: h.runChatTurn,
  sendMessageSchema: z.object({ content: z.string().min(1).max(8000) }),
}));

import { GenerationCancelledError } from "@/lib/ai/providers/types";
import { handleChatStream } from "./chat-stream";

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request("https://app.test/api/chat/stream", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function readEvents(response: Response): Promise<Array<Record<string, unknown>>> {
  const text = await response.text();
  return text
    .split("\n")
    .filter((l) => l.startsWith("data:"))
    .map((l) => JSON.parse(l.slice(5)) as Record<string, unknown>);
}

beforeEach(() => {
  h.getSession.mockReset().mockResolvedValue({ user: { id: "u1" } });
  h.runChatTurn.mockReset();
});

describe("POST /api/chat/stream", () => {
  it("rejects signed-out users and never runs a turn", async () => {
    h.getSession.mockResolvedValue(null);
    const res = await handleChatStream(post({ content: "hi" }), "r1");
    expect(res.status).toBe(401);
    expect(h.runChatTurn).not.toHaveBeenCalled();
  });

  it("rejects cross-origin posts", async () => {
    const res = await handleChatStream(post({ content: "hi" }, { origin: "https://evil.test" }), "r1");
    expect(res.status).toBe(403);
    expect(h.runChatTurn).not.toHaveBeenCalled();
  });

  it("rejects non-POST, bad JSON, invalid and oversized bodies", async () => {
    const get = new Request("https://app.test/api/chat/stream");
    expect((await handleChatStream(get, "r")).status).toBe(405);
    expect((await handleChatStream(post("{nope"), "r")).status).toBe(400);
    expect((await handleChatStream(post({ content: "" }), "r")).status).toBe(400);
    expect((await handleChatStream(post("x".repeat(70 * 1024)), "r")).status).toBe(413);
    expect(h.runChatTurn).not.toHaveBeenCalled();
  });

  it("streams deltas then done, using the session user (never one from the body)", async () => {
    h.runChatTurn.mockImplementation(async (_u: string, _d: unknown, onDelta: (t: string) => void) => {
      onDelta("Hel");
      onDelta("lo");
      return { conversationId: "c1" };
    });
    const res = await handleChatStream(post({ content: "hi", userId: "attacker" }), "r1");
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(await readEvents(res)).toEqual([
      { type: "delta", text: "Hel" },
      { type: "delta", text: "lo" },
      { type: "done", conversationId: "c1" },
    ]);
    expect(h.runChatTurn.mock.calls[0]![0]).toBe("u1");
  });

  it("shows known messages but hides internal error details", async () => {
    h.runChatTurn.mockRejectedValueOnce(new Error("Too many requests. Try again in 5s."));
    expect(await readEvents(await handleChatStream(post({ content: "hi" }), "r"))).toEqual([
      { type: "error", message: "Too many requests. Try again in 5s." },
    ]);
    h.runChatTurn.mockRejectedValueOnce(new Error('relation "ai_messages" does not exist (SELECT secret)'));
    const [event] = await readEvents(await handleChatStream(post({ content: "hi" }), "r"));
    expect(event).toEqual({ type: "error", message: "Couldn't send that message. Try again." });
  });

  it("aborts the model call when the browser disconnects (Stop) and sends no result", async () => {
    let seenSignal: AbortSignal | undefined;
    h.runChatTurn.mockImplementation(
      (_u: string, _d: unknown, _onDelta: unknown, signal: AbortSignal) =>
        new Promise((_resolve, reject) => {
          seenSignal = signal;
          signal.addEventListener("abort", () => reject(new GenerationCancelledError()));
        }),
    );
    const res = await handleChatStream(post({ content: "hi" }), "r1");
    const reader = res.body!.getReader();
    await reader.read(); // ": connected"
    await reader.cancel();
    await vi.waitFor(() => expect(seenSignal?.aborted).toBe(true));
  });
});
