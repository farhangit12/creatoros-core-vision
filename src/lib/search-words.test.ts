import { describe, expect, it } from "vitest";
import { closestWord, searchWords, slips } from "./search-words";

describe("searchWords", () => {
  it("drops small words and signs, but not the whole search", () => {
    expect(searchWords("How do I edit my Travel-vlog?")).toEqual(["edit", "travel", "vlog"]);
    expect(searchWords("the")).toEqual(["the"]);
    expect(searchWords("%%")).toEqual([]);
  });
  it("keeps Hindi words whole", () => {
    expect(searchWords("दिवाली वीडियो")).toEqual(["दिवाली", "वीडियो"]);
  });
});

describe("typing slips", () => {
  it.each([
    ["scirpt", "script", 1],
    ["thumbnial", "thumbnail", 1],
    ["camra", "camera", 1],
    ["cat", "dog", 3],
  ])("%s to %s is %i", (a, b, n) => expect(slips(a, b)).toBe(n));

  it("picks the word that was used, and never guesses at short or distant words", () => {
    expect(closestWord("thumbnial", ["travel", "thumbnail"])).toBe("thumbnail");
    expect(closestWord("cta", ["cat"])).toBeNull();
    expect(closestWord("banana", ["thumbnail"])).toBeNull();
  });
  it("leaves a word alone that is part of a used one", () => {
    expect(closestWord("thumb", ["thumbs", "thumbnail"])).toBe("thumb");
  });
});
