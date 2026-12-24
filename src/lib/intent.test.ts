import { describe, expect, it } from "vitest";
import { matchCommand, matchNames, TARGETS } from "./intent";

const best = (q: string) => matchCommand(q).targets[0]?.id;

describe("matchCommand", () => {
  it("returns nothing for an empty query", () => {
    expect(matchCommand("   ")).toEqual({ targets: [], sure: true });
  });
  it.each([
    ["script studio", "script"],
    ["write a script about cats", "script"],
    ["make a thumbnail", "thumbnail"],
    ["thumb", "thumbnail"],
    ["create an image", "image"],
    ["create project", "create-project"],
    ["how many credits", "credits"],
    ["plan my week", "planner"],
    ["upgrade plan", "billing"],
    ["knowledge", "knowledge"],
    ["home", "dashboard"],
  ])("%s opens %s, and is sure of it", (query, id) => {
    expect(best(query)).toBe(id);
    expect(matchCommand(query).sure).toBe(true);
  });
  it("is unsure about a question it cannot answer", () => {
    expect(matchCommand("what is a good title for cats").sure).toBe(false);
    expect(matchCommand("zzzz")).toEqual({ targets: [], sure: false });
  });
  it("caps the list", () => {
    expect(matchCommand("open", 3).targets).toHaveLength(3);
  });
  it("has unique ids and only opens pages", () => {
    expect(new Set(TARGETS.map((t) => t.id)).size).toBe(TARGETS.length);
    expect(TARGETS.every((t) => /^\/[a-z-]+$/.test(t.to))).toBe(true);
  });
});

describe("matchNames", () => {
  const items = [{ name: "Summer Series" }, { name: "summary.pdf" }, { name: "Winter" }];
  it("finds names without caring about case", () => {
    expect(matchNames(items, "SUMM").map((i) => i.name)).toEqual(["Summer Series", "summary.pdf"]);
  });
  it("needs two letters and respects the limit", () => {
    expect(matchNames(items, "s")).toEqual([]);
    expect(matchNames(items, "summ", 1)).toHaveLength(1);
  });
});
