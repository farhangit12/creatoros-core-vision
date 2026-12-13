import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProviderHttpError } from "./providers/types";

const h = vi.hoisted(() => ({
  primary: { id: "primary", generate: vi.fn() },
  fallback: { id: "fallback", generate: vi.fn() },
}));

vi.mock("./registry", () => ({
  resolveOperation: () => ({
    operation: "chat",
    feature: "chat",
    provider: "primary",
    model: "m1",
    fallback: { provider: "fallback", model: "m2" },
  }),
  getTextProvider: () => h.primary,
  getFallbackTextProvider: () => h.fallback,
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

  it("falls back on a 404 (provider removed the model)", async () => {
    h.primary.generate.mockRejectedValue(new ProviderHttpError("model does not exist", 404));
    h.fallback.generate.mockResolvedValue(ok("b"));
    const r = await generateText("chat", { prompt: "hi" });
    expect(r).toMatchObject({ provider: "fallback", fellBack: true });
  });

  it("does not fall back on a 400", async () => {
    h.primary.generate.mockRejectedValue(new ProviderHttpError("bad", 400));
    await expect(generateText("chat", { prompt: "hi" })).rejects.toThrow("bad");
    expect(h.fallback.generate).not.toHaveBeenCalled();
  });
});
