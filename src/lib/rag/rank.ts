import { cosineSimilarity, topK } from "@/lib/ds/top-k";

export type Candidate = {
  id: string;
  sourceId: string;
  sourceType: string;
  title: string | null;
  content: string;
  embedding: number[];
};

// Pure ranking step (shared by production retrieval and the eval harness):
// top-k by cosine similarity, dropping weak matches so unrelated text is never
// injected into a prompt just to fill k slots.
export function rankChunks(candidates: Candidate[], query: number[], k: number, minScore = 0.15) {
  return topK(
    candidates.map((c) => ({ chunk: c, score: cosineSimilarity(c.embedding, query) })),
    k,
    (r) => r.score,
  ).filter((r) => r.score >= minScore);
}
