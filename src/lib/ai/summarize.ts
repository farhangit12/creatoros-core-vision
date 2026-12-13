import { LruCache } from "@/lib/ds/lru-cache";
import type { ChatMessage } from "./types";

// Older turns that no longer fit the chat window are folded into a short summary so the AI keeps the gist.
// A summary costs an extra model call, so it is only made once enough turns have dropped out, then refreshed
// in batches (not every turn). The cache is per serverless instance; a cold instance just re-summarizes.
export const MIN_DROPPED_TO_SUMMARIZE = 8;
export const REFRESH_AFTER_NEW_DROPPED = 8;
const MAX_SUMMARY_CHARS = 2000;
const MAX_MESSAGE_CHARS = 800;
const MAX_PROMPT_CHARS = 12_000;

type Entry = { covered: number; summary: string };
const cache = new LruCache<Entry>(200, 6 * 60 * 60 * 1000);

export async function summarizeDropped(
  conversationId: string,
  dropped: ChatMessage[],
  generate: (prompt: string) => Promise<string>,
): Promise<string | null> {
  if (dropped.length < MIN_DROPPED_TO_SUMMARIZE) return null;
  const cached = cache.get(conversationId);
  if (cached && dropped.length - cached.covered < REFRESH_AFTER_NEW_DROPPED) return cached.summary;

  const fresh = dropped
    .slice(cached?.covered ?? 0)
    .filter((m) => m.role !== "system")
    .map((m) => `${m.role}: ${m.content.slice(0, MAX_MESSAGE_CHARS)}`)
    .join("\n")
    .slice(0, MAX_PROMPT_CHARS);
  const prompt = [
    "Summarize this conversation so it can be continued later. Keep names, decisions, goals and preferences.",
    "Write at most 8 short bullet points. Output only the summary.",
    cached ? `Summary so far:\n${cached.summary}\n` : "",
    `New messages:\n${fresh}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const summary = (await generate(prompt)).trim().slice(0, MAX_SUMMARY_CHARS);
    if (!summary) return cached?.summary ?? null;
    cache.set(conversationId, { covered: dropped.length, summary });
    return summary;
  } catch {
    return cached?.summary ?? null; // best-effort: chat still works without a summary
  }
}
