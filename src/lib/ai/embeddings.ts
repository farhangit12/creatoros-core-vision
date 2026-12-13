import {
  cloudflareEmbedder,
  cloudflareEmbeddingsConfigured,
} from "./providers/embedding/cloudflare";
// Embedding provider interface (Rule 24). The fake uses the hashing trick:
// words -> hashed buckets, L2-normalized. It captures real word overlap (so
// retrieval + evals behave sensibly offline) but NOT semantics/synonyms — a real
// embedding model replaces it behind the same interface.
export interface Embedder {
  readonly isMock: boolean;
  readonly dims: number;
  embed(texts: string[]): Promise<number[][]>;
}

const DIMS = 256;

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

export const tokenize = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

export function embedOne(text: string): number[] {
  const v = new Array<number>(DIMS).fill(0);
  for (const w of tokenize(text)) {
    const h = fnv1a(w);
    v[h % DIMS]! += h & 0x100 ? 1 : -1; // sign bit reduces collision bias
  }
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  return norm === 0 ? v : v.map((x) => x / norm);
}

export const fakeEmbedder: Embedder = {
  isMock: true,
  dims: DIMS,
  async embed(texts) {
    return texts.map(embedOne);
  },
};

// Single swap point. Real Cloudflare embeddings when the account credentials
// are configured, otherwise the lexical fake. Vectors of different sizes are
// never compared (retrieval skips mismatched ones), so after switching,
// re-index files and re-save memories to make them searchable again.
export function getEmbedder(): Embedder {
  return cloudflareEmbeddingsConfigured() ? cloudflareEmbedder : fakeEmbedder;
}
