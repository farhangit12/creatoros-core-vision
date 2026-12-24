import { describe, expect, it } from "vitest";
import { growBranches, topicOf } from "./memory-tree";

describe("topicOf", () => {
  it.each([
    ["Use a casual, funny tone", "Voice"],
    ["My viewers are beginners", "Audience"],
    ["I want to grow to 10,000 subscribers", "Goals"],
    ["My channel makes travel videos", "Content"],
    ["Never use clickbait", "Preferences"],
    ["Born in Pune", "Other"],
  ])("%s -> %s", (text, topic) => expect(topicOf(text)).toBe(topic));
});

describe("growBranches", () => {
  it("is empty when nothing is stored", () => expect(growBranches([], [])).toEqual([]));
  it("shows only topics that hold something, and every item exactly once", () => {
    const branches = growBranches(
      [
        { id: "1", content: "Born in Pune" },
        { id: "2", content: "Casual tone" },
        { id: "3", content: "Friendly voice" },
      ],
      [{ id: "d", name: "guide.pdf" }],
    );
    expect(branches.map((b) => [b.name, b.leaves.map((l) => l.id)])).toEqual([
      ["Voice", ["2", "3"]],
      ["Other", ["1"]],
      ["Documents", ["d"]],
    ]);
  });
});
