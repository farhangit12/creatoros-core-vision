import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProviderHttpError } from "./providers/types";

const h = vi.hoisted(() => ({
  primary: { id: "primary", generate: vi.fn() },
  fallback: { id: "fallback", generate: vi.fn() },
  last: { id: "last", generate: vi.fn() },
}));

vi.mock("./registry", () => ({
  resolveOperation: () => ({
    operation: "chat",
    feature: "chat",
    provider: "primary",
    model: "m1",
    fallbacks: [
      { provider: "fallback", model: "m2" },
      { provider: "last", model: "m3" },
    ],
  }),
  getTextProviderById: (id: "primary" | "fallback" | "last") => h[id],
}));

import { generateText } from "./router";

const ok = (content: string) => ({ content, usage: { inputTokens: 1, outputTokens: 1 } });

describe("generateText routing", () => {
  beforeEach(() => {
    h.primary.generate.mockReset();
    h.fallback.generate.mockReset();
  });

  it("uses the primary provider when it succeeds", async () => {
    h.primary.generate.mockResolvedValue(ok("a"));
    const r = await generateText("chat", { prompt: "hi" });
    expect(r).toMatchObject({ provider: "primary", model: "m1", fellBack: false });
    expect(h.fallback.generate).not.toHaveBeenCalled();
  });

  it("falls back on a 429", async () => {
    h.primary.generate.mockRejectedValue(new ProviderHttpError("limited", 429));
    h.fallback.generate.mockResolvedValue(ok("b"));
    const r = await generateText("chat", { prompt: "hi" });
    expect(r).toMatchObject({ provider: "fallback", model: "m2", fellBack: true });
  });

  it("falls back when the model takes too long", async () => {
    h.primary.generate.mockRejectedValue(new Error("Groq timed out after 55000ms"));
    h.fallback.generate.mockResolvedValue(ok("b"));
    const r = await generateText("script.generate", { prompt: "hi" });
    expect(r).toMatchObject({ provider: "fallback", fellBack: true });
  });

  it("falls back on a 404 (provider removed the model)", async () => {
    h.primary.generate.mockRejectedValue(new ProviderHttpError("model does not exist", 404));
    h.fallback.generate.mockResolvedValue(ok("b"));
    const r = await generateText("chat", { prompt: "hi" });
    expect(r).toMatchObject({ provider: "fallback", fellBack: true });
  });

  it("tries the next backup when the first one also fails, and reports all failures", async () => {
    vi.resetModules();
    const { generateText: generate } = await import("./router");
    const { ProviderHttpError: FreshError } = await import("./providers/types");
    h.primary.generate.mockRejectedValue(new FreshError("limited", 429));
    h.fallback.generate.mockRejectedValue(new FreshError("also limited", 429));
    h.last.generate.mockResolvedValueOnce(ok("c"));
    expect(await generate("chat", { prompt: "hi" })).toMatchObject({
      provider: "last",
      model: "m3",
      fellBack: true,
    });

    h.last.generate.mockRejectedValueOnce(new FreshError("none free", 404));
    await expect(generate("chat", { prompt: "hi" }, undefined, undefined, false)).rejects.toThrow(
      /limited.*also limited.*none free/,
    );
  });

  it("says so when every model's daily limit is used up", async () => {
    vi.resetModules();
    const { generateText: generate } = await import("./router");
    const { ProviderHttpError: FreshError } = await import("./providers/types");
    for (const provider of [h.primary, h.fallback, h.last])
      provider.generate.mockRejectedValue(
        new FreshError("Rate limit reached: requests per day", 429),
      );
    await expect(generate("chat", { prompt: "hi" })).rejects.toThrow("Try again tomorrow");
  });

  it("skips a model that keeps failing", async () => {
    vi.resetModules();
    const { generateText: generate } = await import("./router");
    const { ProviderHttpError: FreshError } = await import("./providers/types");
    h.primary.generate.mockRejectedValue(new FreshError("down", 503));
    h.fallback.generate.mockResolvedValue(ok("b"));
    for (let i = 0; i < 4; i++) await generate("chat", { prompt: "hi" });
    expect(h.primary.generate).toHaveBeenCalledTimes(3);
    expect(h.fallback.generate).toHaveBeenCalledTimes(4);
  });

  it("does not fall back on a 400", async () => {
    h.primary.generate.mockRejectedValue(new ProviderHttpError("bad", 400));
    await expect(generateText("chat", { prompt: "hi" })).rejects.toThrow("bad");
    expect(h.fallback.generate).not.toHaveBeenCalled();
  });
});

describe("generateText waiting in line", () => {
  beforeEach(() => {
    for (const provider of [h.primary, h.fallback, h.last]) provider.generate.mockReset();
    vi.resetModules();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  const setup = async () => {
    const { ProviderHttpError: FreshError } = await import("./providers/types");
    const { generateText: generate } = await import("./router");
    const busy = (seconds: string) =>
      new FreshError("limited", 429, new Headers({ "retry-after": seconds }));
    for (const provider of [h.fallback, h.last]) provider.generate.mockRejectedValue(busy("20"));
    return { generate, busy, FreshError };
  };

  it("waits as long as the AI asks, says so, and then answers", async () => {
    const { generate, busy } = await setup();
    h.primary.generate.mockRejectedValueOnce(busy("7")).mockResolvedValue(ok("a"));
    const onBusy = vi.fn();
    const reply = generate("chat", { prompt: "hi" }, undefined, undefined, onBusy);
    await vi.advanceTimersByTimeAsync(6_900);
    expect(onBusy).toHaveBeenCalledTimes(1);
    expect(h.primary.generate).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(await reply).toMatchObject({ provider: "primary", fellBack: false });
  });

  it("gives up after three tries", async () => {
    const { generate, busy } = await setup();
    h.primary.generate.mockRejectedValue(busy("2"));
    const reply = expect(generate("chat", { prompt: "hi" })).rejects.toThrow("limited");
    await vi.advanceTimersByTimeAsync(10_000);
    await reply;
    expect(h.primary.generate).toHaveBeenCalledTimes(3);
  });

  it("doesn't wait when the wait would be long", async () => {
    const { generate, busy } = await setup();
    for (const provider of [h.primary, h.fallback, h.last])
      provider.generate.mockRejectedValue(busy("50"));
    await expect(generate("chat", { prompt: "hi" })).rejects.toThrow("limited");
    expect(h.primary.generate).toHaveBeenCalledTimes(1);
  });

  it("stops waiting when the person presses Stop", async () => {
    const { generate, busy } = await setup();
    h.primary.generate.mockRejectedValue(busy("7"));
    const stop = new AbortController();
    const reply = expect(generate("chat", { prompt: "hi", signal: stop.signal })).rejects.toThrow(
      "Generation stopped.",
    );
    await vi.advanceTimersByTimeAsync(1_000);
    stop.abort();
    await reply;
    expect(h.primary.generate).toHaveBeenCalledTimes(1);
  });
});

describe("generateText streaming", () => {
  beforeEach(() => {
    h.primary.generate.mockReset();
    h.fallback.generate.mockReset();
    delete (h.primary as { generateStream?: unknown }).generateStream;
    // Fresh module = fresh circuit-breaker state (earlier tests tripped it).
    vi.resetModules();
  });

  async function freshError() {
    return (await import("./providers/types")).ProviderHttpError;
  }

  async function freshGenerateText() {
    return (await import("./router")).generateText;
  }

  it("forwards deltas from a streaming provider", async () => {
    (h.primary as { generateStream?: unknown }).generateStream = vi.fn(
      async (_r, onDelta: (t: string) => void) => {
        onDelta("a");
        onDelta("b");
        return ok("ab");
      },
    );
    const seen: string[] = [];
    const r = await (
      await freshGenerateText()
    )("chat", { prompt: "hi" }, undefined, (t) => seen.push(t));
    expect(seen).toEqual(["a", "b"]);
    expect(r.result.content).toBe("ab");
  });

  it("emits the whole reply as one delta for a non-streaming provider", async () => {
    h.primary.generate.mockResolvedValue(ok("whole"));
    const seen: string[] = [];
    await (
      await freshGenerateText()
    )("chat", { prompt: "hi" }, undefined, (t) => seen.push(t));
    expect(seen).toEqual(["whole"]);
  });

  it("falls back when the stream fails before any text", async () => {
    (h.primary as { generateStream?: unknown }).generateStream = vi
      .fn()
      .mockRejectedValue(new (await freshError())("limited", 429));
    h.fallback.generate.mockResolvedValue(ok("b"));
    const seen: string[] = [];
    const r = await (
      await freshGenerateText()
    )("chat", { prompt: "hi" }, undefined, (t) => seen.push(t));
    expect(r.fellBack).toBe(true);
    expect(seen).toEqual(["b"]);
  });

  it("does NOT fall back once text was already delivered (would duplicate output)", async () => {
    const FreshError = await freshError();
    (h.primary as { generateStream?: unknown }).generateStream = vi.fn(
      async (_r, onDelta: (t: string) => void) => {
        onDelta("partial");
        throw new FreshError("upstream died", 503);
      },
    );
    const generate = await freshGenerateText();
    await expect(generate("chat", { prompt: "hi" }, undefined, () => undefined)).rejects.toThrow(
      "upstream died",
    );
    expect(h.fallback.generate).not.toHaveBeenCalled();
  });
});

describe("generateText stop (user cancel)", () => {
  beforeEach(() => {
    h.primary.generate.mockReset();
    h.fallback.generate.mockReset();
    delete (h.primary as { generateStream?: unknown }).generateStream;
    vi.resetModules();
  });

  it("aborts the provider call, does not fall back, and rejects as cancelled", async () => {
    const { generateText: generate } = await import("./router");
    const { GenerationCancelledError } = await import("./providers/types");
    const outer = new AbortController();
    h.primary.generate.mockImplementation(
      (req: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          req.signal.addEventListener("abort", () => reject(new Error("aborted by fetch")));
        }),
    );
    const pending = generate("chat", { prompt: "hi", signal: outer.signal });
    outer.abort();
    await expect(pending).rejects.toBeInstanceOf(GenerationCancelledError);
    expect(h.fallback.generate).not.toHaveBeenCalled();
  });

  it("refuses to start when already stopped", async () => {
    const { generateText: generate } = await import("./router");
    const outer = new AbortController();
    outer.abort();
    await expect(generate("chat", { prompt: "hi", signal: outer.signal })).rejects.toThrow(
      "Generation stopped.",
    );
    expect(h.primary.generate).not.toHaveBeenCalled();
  });
});
