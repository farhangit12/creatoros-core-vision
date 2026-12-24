import { describe, expect, it } from "vitest";
import { imageDimensions } from "@/lib/ai/image-size";
import {
  CREDIT_ESTIMATES,
  PLANS,
  creditsForTokens,
  formatEstimate,
  imageCost,
  indexCost,
  planOf,
  scriptGenerateCost,
  scriptRewriteCost,
} from "./credits";

describe("credits", () => {
  it("charges 1 credit per 1,000 tokens, rounded up, at least 1", () => {
    expect([1, 1000, 1001, 9800].map(creditsForTokens)).toEqual([1, 1, 2, 10]);
  });

  it("prices pictures by their share of the free allowance", () => {
    const image = { kind: "image", aspectRatio: "1:1", hasReference: false, count: 1 } as const;
    expect(imageCost(image).max).toBe(5);
    expect(imageCost({ ...image, hasReference: true }).max).toBe(6);
    expect(imageCost({ ...image, quality: "draft" }).max).toBe(2);
    expect(imageCost({ ...image, count: 4 }).max).toBe(20);
    expect(imageCost({ ...image, kind: "thumbnail", aspectRatio: "16:9" }).max).toBe(8);
  });

  it("only uses picture sizes that were checked with the model", () => {
    const size = (kind: "image" | "thumbnail", aspectRatio: string, quality?: "draft") =>
      Object.values(imageDimensions({ kind, aspectRatio, quality }));
    expect(size("thumbnail", "16:9")).toEqual([1280, 720]);
    expect(size("thumbnail", "9:16")).toEqual([720, 1280]);
    expect(size("thumbnail", "1:1")).toEqual([1024, 1024]);
    expect(size("image", "16:9")).toEqual([1024, 576]);
    expect(size("image", "1:1", "draft")).toEqual([512, 512]);
    expect(size("image", "nonsense")).toEqual([1024, 1024]);
  });

  it("never shows a usual price above the highest price", () => {
    const all = [
      ...Object.values(CREDIT_ESTIMATES),
      scriptGenerateCost(true, "best"),
      scriptGenerateCost(false, "fast"),
      scriptRewriteCost(4),
      indexCost(100_000),
    ];
    for (const { typical, max } of all) expect(typical).toBeLessThanOrEqual(max);
    expect(indexCost(0).max).toBe(1);
    expect(indexCost(100_000).max).toBe(8);
    expect(formatEstimate({ typical: 1, max: 1 })).toBe("1 credit");
    expect(formatEstimate({ typical: 2, max: 10 })).toBe("About 2 credits, at most 10");
  });

  it("gives more of everything on each higher plan", () => {
    const { free, pro, scale } = PLANS;
    const limits = [
      "dailyCredits",
      "imagesAtOnce",
      "thumbnailsAtOnce",
      "storageBytes",
      "sharedPoolStop",
    ] as const;
    for (const key of limits) {
      expect(free[key]).toBeLessThan(pro[key]);
      expect(pro[key]).toBeLessThan(scale[key]);
    }
    expect(pro.monthlyCredits).toBeGreaterThan(free.monthlyCredits ?? Infinity);
    expect(scale.monthlyCredits).toBeNull(); // unlimited
    expect(planOf("something old")).toBe(free);
  });
});
