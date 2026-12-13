import { describe, expect, it } from "vitest";
import { LruCache } from "./lru-cache";
import { RateLimiter } from "./rate-limit";
import { cosineSimilarity, topK } from "./top-k";

describe("LruCache", () => {
  it("evicts the least-recently-used entry past max", () => {
    const c = new LruCache<number>(2, 1000);
    c.set("a", 1);
    c.set("b", 2);
    c.get("a"); // a is now most recent
    c.set("c", 3);
    expect(c.get("b")).toBeUndefined();
    expect(c.get("a")).toBe(1);
    expect(c.size).toBe(2);
  });

  it("expires entries after the TTL", () => {
    let t = 0;
    const c = new LruCache<number>(5, 100, () => t);
    c.set("a", 1);
    t = 99;
    expect(c.get("a")).toBe(1);
    t = 101;
    expect(c.get("a")).toBeUndefined();
  });
});

describe("RateLimiter", () => {
  it("allows a burst, blocks, then refills", () => {
    let t = 0;
    const rl = new RateLimiter(2, 1, () => t); // 2 burst, 1/sec
    expect(rl.take("u").allowed).toBe(true);
    expect(rl.take("u").allowed).toBe(true);
    const blocked = rl.take("u");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(1000);
    t = 1000;
    expect(rl.take("u").allowed).toBe(true);
  });

  it("isolates keys", () => {
    const rl = new RateLimiter(1, 0.001, () => 0);
    expect(rl.take("a").allowed).toBe(true);
    expect(rl.take("b").allowed).toBe(true);
    expect(rl.take("a").allowed).toBe(false);
  });
});

describe("topK / cosine", () => {
  it("returns the k best, highest first, matching a full sort", () => {
    const data = [5, 1, 9, 3, 7, 2, 8];
    expect(topK(data, 3, (n) => n)).toEqual([9, 8, 7]);
    expect(topK(data, 0, (n) => n)).toEqual([]);
    expect(topK(data, 99, (n) => n)).toEqual([...data].sort((a, b) => b - a));
  });

  it("computes cosine similarity", () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
    expect(() => cosineSimilarity([1], [1, 2])).toThrow();
  });
});
