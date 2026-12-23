import { afterEach, expect, it, vi } from "vitest";
import { openrouterTextProvider } from "./openrouter";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("only allows providers that do not collect prompts, streaming or not", async () => {
  vi.stubEnv("OPENROUTER_API_KEY", "test");
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ choices: [{ message: { content: "ok" } }] }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const request = {
    operation: "chat" as const,
    model: "openrouter/free",
    messages: [{ role: "user" as const, content: "hi" }],
  };
  await openrouterTextProvider.generate(request);
  await openrouterTextProvider.generateStream?.(request, () => undefined).catch(() => undefined);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  for (const [, init] of fetchMock.mock.calls)
    expect(JSON.parse(String(init.body)).provider).toEqual({ data_collection: "deny" });
});
