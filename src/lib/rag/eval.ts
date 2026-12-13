import { chunkText } from "@/lib/ai/chunker";
import { getEmbedder } from "@/lib/ai/embeddings";
import { type Candidate, rankChunks } from "./rank";

export type EvalDoc = { id: string; text: string };
export type EvalQuery = { q: string; relevant: string };

// Retrieval quality metrics over a labelled set (Rule 25):
//  - hit-rate@k: share of queries whose relevant doc appears in the top k
//  - MRR: mean of 1/rank of the first relevant doc (0 if absent)
// Runs the same chunk -> embed -> rank pipeline as production, in memory.
export async function evaluateRetrieval(docs: EvalDoc[], queries: EvalQuery[], k = 3) {
  const embedder = getEmbedder();
  const candidates: Candidate[] = [];
  for (const d of docs) {
    const chunks = chunkText(d.text);
    const vecs = await embedder.embed(chunks);
    chunks.forEach((content, i) =>
      candidates.push({
        id: `${d.id}#${i}`,
        sourceId: d.id,
        sourceType: "document",
        title: d.id,
        content,
        embedding: vecs[i]!,
      }),
    );
  }

  let hits = 0;
  let rrSum = 0;
  const failures: string[] = [];
  for (const { q, relevant } of queries) {
    const qv = (await embedder.embed([q]))[0]!;
    // Rank documents (not chunks): first occurrence of each source wins.
    const ranked = rankChunks(candidates, qv, 20, 0);
    const order = [...new Set(ranked.map((r) => r.chunk.sourceId))];
    const pos = order.indexOf(relevant);
    if (pos >= 0 && pos < k) hits++;
    else failures.push(q);
    if (pos >= 0) rrSum += 1 / (pos + 1);
  }
  return { hitRateAtK: hits / queries.length, mrr: rrSum / queries.length, failures };
}
