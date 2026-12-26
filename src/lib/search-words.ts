import { FILLER } from "@/lib/intent";

const MAX_WORDS = 8;

/** The words that matter in a search. Works in any script, so Hindi and Hinglish are fine. */
export function searchWords(query: string): string[] {
  const all = query
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);
  const useful = all.filter((w) => !FILLER.has(w));
  return [...new Set(useful.length ? useful : all)].slice(0, MAX_WORDS);
}

/** How many typing slips (missing, extra, wrong or swapped letters) lie between two words. */
export function slips(a: string, b: string): number {
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let cost = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        cost = Math.min(cost, beforeLast[j - 2]! + 1);
      row.push(cost);
    }
    [beforeLast, last] = [last, row];
  }
  return last[b.length]!;
}

/** Short words are too alike to guess at: one slip from four letters, two from eight. */
export const allowedSlips = (word: string) => (word.length < 4 ? 0 : word.length < 8 ? 1 : 2);

/** The word a person most likely meant, out of the ones they have used, most used first. */
export function closestWord(word: string, used: readonly string[]): string | null {
  let best: string | null = null;
  let fewest = allowedSlips(word) + 1;
  for (const candidate of used) {
    if (candidate.includes(word)) return word;
    const n = slips(word, candidate);
    if (n < fewest) [best, fewest] = [candidate, n];
  }
  return best;
}
