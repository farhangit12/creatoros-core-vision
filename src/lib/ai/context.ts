import type { ChatMessage } from "./types";

// ~4 chars/token is the usual rough estimate for English. It is a budget guard,
// not a billing meter -- real usage still comes back from the provider.
export const estimateTokens = (text: string): number => Math.ceil(text.length / 4);

/**
 * Sliding window: keeps the newest messages that fit `budgetTokens` (always at
 * least the latest one). Without this a long conversation is resent in full on
 * every turn, growing cost and eventually exceeding the model's context.
 * shortcut: older turns are dropped, not summarized (a summary costs an extra
 * model call per turn). Add summarization if users lose context in long chats.
 */
export function fitToBudget(messages: ChatMessage[], budgetTokens: number): ChatMessage[] {
  let remaining = budgetTokens;
  let start = messages.length;
  for (let i = messages.length - 1; i >= 0; i--) {
    const cost = estimateTokens(messages[i]!.content);
    if (cost > remaining && start < messages.length) break;
    remaining -= cost;
    start = i;
  }
  return messages.slice(start);
}
