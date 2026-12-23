import { describe, expect, it, vi } from "vitest";
import { MIN_DROPPED_TO_SUMMARIZE, REFRESH_AFTER_NEW_DROPPED, summarizeDropped } from "./summarize";
import type { ChatMessage } from "./types";

const msgs = (n: number): ChatMessage[] =>
  Array.from({ length: n }, (_, i) => ({
    role: i % 2 ? "assistant" : "user",
    content: `message ${i}`,
  }));

describe("summarizeDropped", () => {
  it("does nothing until enough turns have dropped out", async () => {
    const generate = vi.fn();
    expect(
      await summarizeDropped("c-few", msgs(MIN_DROPPED_TO_SUMMARIZE - 1), generate),
    ).toBeNull();
    expect(generate).not.toHaveBeenCalled();
  });

  it("summarizes once, then reuses the cached summary until enough new turns drop", async () => {
    const generate = vi.fn().mockResolvedValue("- they plan a travel vlog");
    const n = MIN_DROPPED_TO_SUMMARIZE;
    expect(await summarizeDropped("c-cache", msgs(n), generate)).toBe("- they plan a travel vlog");
    await summarizeDropped("c-cache", msgs(n + 1), generate);
    expect(generate).toHaveBeenCalledTimes(1);
    await summarizeDropped("c-cache", msgs(n + REFRESH_AFTER_NEW_DROPPED), generate);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1]![0]).toContain("Summary so far:");
  });

  it("falls back to no summary (not an error) when the model call fails", async () => {
    const generate = vi.fn().mockRejectedValue(new Error("down"));
    expect(await summarizeDropped("c-fail", msgs(MIN_DROPPED_TO_SUMMARIZE), generate)).toBeNull();
  });
});
