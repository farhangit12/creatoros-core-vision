import type { Embedder } from "../../embeddings";

// Cloudflare Workers AI text embeddings. Uses the same account credentials as
// the image provider, so no new key is needed. Only provider files read API keys.
const MODEL = "@cf/baai/bge-base-en-v1.5"; // 768 dimensions
const DIMS = 768;
const BATCH_SIZE = 50;
const TIMEOUT_MS = 20_000;
const MAX_ATTEMPTS = 2; // one retry on 429/5xx/transport errors

export function cloudflareEmbeddingsConfigured(): boolean {
  return Boolean(process.env["CLOUDFLARE_ACCOUNT_ID"] && process.env["CLOUDFLARE_API_TOKEN"]);
}

async function embedBatch(texts: string[]): Promise<number[][]> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${process.env["CLOUDFLARE_ACCOUNT_ID"]}/ai/run/${MODEL}`;
  let lastError: Error = new Error("Embedding request failed.");
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env["CLOUDFLARE_API_TOKEN"]}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text: texts }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status === 429 || response.status >= 500) {
        lastError = new Error(`Embedding service unavailable (${response.status}).`);
        continue;
      }
      if (!response.ok) throw new Error(`Embedding request rejected (${response.status}).`);
      const json = (await response.json()) as { result?: { data?: unknown } };
      const data = json.result?.data;
      // Response is untrusted: check shape before it reaches the database.
      if (
        !Array.isArray(data) ||
        data.length !== texts.length ||
        !data.every(
          (v) => Array.isArray(v) && v.length === DIMS && v.every((n) => Number.isFinite(n)),
        )
      ) {
        throw new Error("Embedding service returned an unexpected response.");
      }
      return data as number[][];
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Embedding")) throw error;
      lastError = error instanceof Error ? error : lastError; // timeout / network: retry
    }
  }
  throw lastError;
}

export const cloudflareEmbedder: Embedder = {
  isMock: false,
  dims: DIMS,
  async embed(texts) {
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      out.push(...(await embedBatch(texts.slice(i, i + BATCH_SIZE))));
    }
    return out;
  },
};
