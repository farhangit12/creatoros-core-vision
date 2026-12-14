import { describe, expect, it } from "vitest";
import { DEFAULT_ORDER, orderFor, rankTargets } from "./intent";

describe("rankTargets", () => {
  it("returns nothing for an empty query", () => {
    expect(rankTargets("   ")).toEqual([]);
  });
  it("finds the script studio for a script command", () => {
    expect(rankTargets("write a script about cats")[0]?.id).toBe("script");
  });
  it("matches credits and billing words", () => {
    expect(rankTargets("how many credits")[0]?.id).toBe("credits");
  });
  it("matches by prefix while typing", () => {
    expect(rankTargets("thumb")[0]?.id).toBe("thumbnail");
  });
  it("returns nothing for unrelated text and caps the list", () => {
    expect(rankTargets("zzzz")).toEqual([]);
    expect(rankTargets("a ai", 3).length).toBeLessThanOrEqual(3);
  });
});

describe("orderFor", () => {
  it("keeps the default order with no panel", () => {
    expect(orderFor(undefined)).toEqual([...DEFAULT_ORDER]);
  });
  it("moves one panel to the front without losing any", () => {
    const o = orderFor("activity");
    expect(o[0]).toBe("activity");
    expect([...o].sort()).toEqual([...DEFAULT_ORDER].sort());
  });
});
