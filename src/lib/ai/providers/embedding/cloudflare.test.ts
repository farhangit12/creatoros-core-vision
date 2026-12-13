import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cloudflareEmbedder, cloudflareEmbeddingsConfigured } from "./cloudflare";
import { getEmbedder } from "../../embeddings";

const vec = () => Array.from({ length: 768 }, (_, i) => i / 768);
const okResponse = (n: number) =>
  new Response(JSON.stringify({ result: { data: Array.from({ length: n }, vec) } }), {
    status: 200,
  });

describe("cloudflare embedder", () => {
  beforeEach(() => {
    process.env["CLOUDFLARE_ACCOUNT_ID"] = "acct";
    process.env["CLOUDFLARE_API_TOKEN"] = "token-for-test";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env["CLOUDFLARE_ACCOUNT_ID"];
    delete process.env["CLOUDFLARE_API_TOKEN"];
  });

  it("is selected only when credentials exist", () => {
    expect(cloudflareEmbeddingsConfigured()).toBe(true);
    expect(getEmbedder().isMock).toBe(false);
    delete process.env["CLOUDFLARE_API_TOKEN"];
    expect(getEmbedder().isMock).toBe(true);
  });

  it("batches requests and sends the bearer token", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) =>
      okResponse(JSON.parse(init.body as string).text.length),
    );
    vi.stubGlobal("fetch", fetchMock);
    const out = await cloudflareEmbedder.embed(Array.from({ length: 120 }, (_, i) => `t${i}`));
    expect(out).toHaveLength(120);
    expect(fetchMock).toHaveBeenCalledTimes(3); // 50 + 50 + 20
    expect((fetchMock.mock.calls[0]![1].headers as Record<string, string>)["Authorization"]).toBe(
      "Bearer token-for-test",
    );
  });

  it("retries once on 5xx then succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(okResponse(1));
    vi.stubGlobal("fetch", fetchMock);
    expect(await cloudflareEmbedder.embed(["a"])).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry a 4xx and rejects malformed responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 400 })),
    );
    await expect(cloudflareEmbedder.embed(["a"])).rejects.toThrow("rejected");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify({ result: { data: [[1, 2]] } }), { status: 200 }),
      ),
    );
    await expect(cloudflareEmbedder.embed(["a"])).rejects.toThrow("unexpected");
  });
});
