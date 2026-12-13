// Splits text into overlapping chunks for retrieval. Prefers paragraph, then
// sentence boundaries so chunks stay coherent; hard-cuts only an oversized
// sentence. Overlap keeps context that straddles a boundary retrievable.
export function chunkText(text: string, maxChars = 800, overlap = 100): string[] {
  if (maxChars < 50 || overlap < 0 || overlap >= maxChars) throw new Error("bad chunk sizes");
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (!clean) return [];

  const pieces: string[] = [];
  for (const para of clean.split(/\n{2,}/)) {
    for (const sentence of para.match(/[^.!?\n]+[.!?]*\s*/g) ?? [para]) {
      for (let i = 0; i < sentence.length; i += maxChars)
        pieces.push(sentence.slice(i, i + maxChars));
    }
  }

  const chunks: string[] = [];
  let cur = "";
  for (const p of pieces) {
    if (cur && cur.length + p.length > maxChars) {
      chunks.push(cur.trim());
      cur = overlap ? cur.slice(-overlap) : "";
    }
    cur += p;
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks.filter(Boolean);
}
