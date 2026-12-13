import { describe, expect, it } from "vitest";
import {
  CREDIT_COSTS,
  PLANS,
  imageCost,
  isUnlimitedPlan,
  scriptGenerateCost,
  scriptRewriteCost,
} from "./credits";

describe("credits", () => {
  it("charges per-image cost linearly", () => {
    expect(imageCost(0)).toBe(0);
    expect(imageCost(4)).toBe(4 * CREDIT_COSTS.perImage);
  });

  it("prices multi-option scripts above single", () => {
    expect(scriptGenerateCost(true)).toBeGreaterThan(scriptGenerateCost(false));
  });

  it("prices rewrite actions, tone changes and unknown actions", () => {
    expect(scriptRewriteCost("shorten")).toBe(2);
    expect(scriptRewriteCost("tone-funny")).toBe(3);
    expect(scriptRewriteCost("does-not-exist")).toBe(scriptRewriteCost("rewrite"));
  });

  it("only Scale is unlimited", () => {
    expect(isUnlimitedPlan("free")).toBe(false);
    expect(isUnlimitedPlan("pro")).toBe(false);
    expect(isUnlimitedPlan("scale")).toBe(true);
    expect(PLANS.free.monthlyCredits).toBeLessThan(PLANS.pro.monthlyCredits);
  });
});
