import { afterEach, expect, it, vi } from "vitest";
import { createOpenAiCompatibleProvider } from "./openai-compatible";

vi.mock("@/lib/server/free-limits", () => ({ warnIfProviderNearLimit: vi.fn() }));
afterEach(() => vi.unstubAllGlobals());

const provider = createOpenAiCompatibleProvider({
  id: "p",
  label: "P",
  url: "https://ai.test/v1",
  apiKeyEnv: "TEST_AI_KEY",
});

async function sentBody(request: Omit<Parameters<typeof provider.generate>[0], "prompt">) {
  vi.stubEnv("TEST_AI_KEY", "k");
  const fetch = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] }),
  );
  vi.stubGlobal("fetch", fetch);
  await provider.generate({ ...request, prompt: "x" });
  return JSON.parse(String(fetch.mock.calls[0]?.[1].body)) as Record<string, unknown>;
}

it("sends reasoning settings only to the models that accept them", async () => {
  const script = "script.generate" as const;
  const gptOss = "openai/gpt-oss-120b";
  const fast = await sentBody({ operation: script, model: gptOss, metadata: { quality: "fast" } });
  expect(fast).not.toHaveProperty("reasoning_effort");
  expect(fast["max_tokens"]).toBe(4096);
  const best = { operation: script, metadata: { quality: "best" } };
  expect(await sentBody({ ...best, model: gptOss })).toMatchObject({
    reasoning_effort: "high",
    max_tokens: 6144,
  });
  expect(await sentBody({ ...best, model: "openrouter/free" })).not.toHaveProperty(
    "reasoning_effort",
  );
  expect(await sentBody({ operation: "chat", model: "qwen/qwen3.6-27b" })).toMatchObject({
    reasoning_format: "hidden",
  });
});
