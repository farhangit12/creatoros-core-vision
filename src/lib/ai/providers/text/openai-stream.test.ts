import { afterEach, describe, expect, it, vi } from "vitest";
import { ProviderHttpError } from "../types";
import { streamChatCompletion } from "./openai-stream";

function sseResponse(chunks: string[], status = 200): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c));
      controller.close();
    },
  });
  return new Response(body, { status });
}

const params = (onDelta: (t: string) => void) => ({
  url: "https://example.test/v1/chat/completions",
  apiKey: "test-key",
  label: "Test",
  body: { model: "m" },
  signal: undefined,
  onDelta,
});

afterEach(() => vi.unstubAllGlobals());

describe("streamChatCompletion", () => {
  it("emits deltas, handles split lines, comments, usage and [DONE]", async () => {
    const d = (content: string) =>
      `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        sseResponse([
          ": keep-alive\n\n",
          d("Hel"),
          // a data line split across two network chunks
          `data: {"choices":[{"delta":{"content":"lo"}}`,
          `]}\n\n`,
          `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\n`,
          `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 } })}\n\n`,
          "data: [DONE]\n\n",
        ]),
      ),
    );
    const seen: string[] = [];
    const result = await streamChatCompletion(params((t) => seen.push(t)));
    expect(seen).toEqual(["Hel", "lo"]);
    expect(result).toMatchObject({
      content: "Hello",
      finishReason: "stop",
      usage: { total_tokens: 5 },
    });
  });

  it("sends stream:true and never leaks the key into the body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse(["data: [DONE]\n\n"]));
    vi.stubGlobal("fetch", fetchMock);
    await streamChatCompletion(params(() => undefined));
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(JSON.parse(init.body as string)).toMatchObject({ stream: true, model: "m" });
    expect(init.body as string).not.toContain("test-key");
  });

  it("throws ProviderHttpError with the status on a non-2xx response", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ error: { message: "slow down" } }), { status: 429 }),
        ),
    );
    await expect(streamChatCompletion(params(() => undefined))).rejects.toMatchObject({
      name: "ProviderHttpError",
      status: 429,
      message: "slow down",
    });
    expect(ProviderHttpError).toBeDefined();
  });

  it("throws when the provider reports an error mid-stream", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          sseResponse([`data: ${JSON.stringify({ error: { message: "boom" } })}\n\n`]),
        ),
    );
    await expect(streamChatCompletion(params(() => undefined))).rejects.toThrow("boom");
  });
});
