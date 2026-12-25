import { cosineSimilarity, topK } from "@/lib/ds/top-k";

export type Candidate = {
  id: string;
  sourceId: string;
  sourceType: string;
  title: string | null;
  content: string;
  embedding: number[];
};

/** The k best hits, without weak ones, so unrelated text never gets into a prompt just to fill a slot. */
export function bestHits<T extends { score: number }>(hits: T[], k: number, minScore = 0.15): T[] {
  return topK(hits, k, (h) => h.score).filter((h) => h.score >= minScore);
}

/** In-memory ranking for the evaluation set. In the app Postgres computes the same cosine score
 * (server/knowledge.ts); knowledge.dbtest.ts checks that the two agree. */
export function rankChunks(candidates: Candidate[], query: number[], k: number, minScore?: number) {
  const scored = candidates.map((c) => ({
    chunk: c,
    score: cosineSimilarity(c.embedding, query),
  }));
  return bestHits(scored, k, minScore);
}
