import { describe, expect, it } from "vitest";
import { replyParts } from "./reply-text";

describe("replyParts", () => {
  it("leaves plain text as it is", () => {
    expect(replyParts("Hello\n- one\n#travel 2**3 and 4**2, a * b")).toEqual([
      "Hello\n- one\n#travel 2**3 and 4**2, a * b",
    ]);
  });

  it("splits out bold text", () => {
    expect(replyParts("1. **Open on sound.** Then **wait**.")).toEqual([
      "1. ",
      "Open on sound.",
      " Then ",
      "wait",
      ".",
    ]);
  });

  it("shows headings as bold lines and stars as dots", () => {
    expect(replyParts("## The **hook**\n* One\n  * Two")).toEqual([
      "",
      "The hook",
      "\n• One\n  • Two",
    ]);
  });

  it("shows bold text while it is still being written", () => {
    expect(replyParts("First, **slow do")).toEqual(["First, ", "slow do", ""]);
    expect(replyParts("First, **slow ")).toEqual(["First, ", "slow", ""]);
    expect(replyParts("## A ")).toEqual(["", "A", ""]);
    expect(replyParts("**A** and **b**")).toEqual(["", "A", " and ", "b", ""]);
  });

  it("does not join marks across lines", () => {
    expect(replyParts("a ** b\n**c\nd** e")).toEqual(["a ** b\n**c\nd** e"]);
  });

  it("stays fast on a long run of stars", () => {
    const start = performance.now();
    replyParts("**a ".repeat(5000));
    replyParts(`**a${" ".repeat(5000)}b`);
    expect(performance.now() - start).toBeLessThan(500);
  });
});
