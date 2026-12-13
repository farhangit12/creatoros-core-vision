import { LruCache } from "./lru-cache";

// Token bucket per key: holds up to `capacity` tokens, refills continuously at
// `refillPerSec`. Allows short bursts but caps the sustained rate. Buckets live in
// a bounded LRU so memory can't grow with the number of distinct keys.
// shortcut: state is per server instance (in-memory). On serverless, back it with
// Upstash/Redis before relying on it for abuse protection.
export class RateLimiter {
  private buckets: LruCache<{ tokens: number; last: number }>;

  constructor(
    private capacity: number,
    private refillPerSec: number,
    private now: () => number = Date.now,
    maxKeys = 10_000,
  ) {
    // An idle bucket is full again after capacity/refill seconds, so expire then.
    this.buckets = new LruCache(maxKeys, (capacity / refillPerSec) * 1000, now);
  }

  take(key: string, cost = 1): { allowed: boolean; retryAfterMs: number } {
    const now = this.now();
    const b = this.buckets.get(key) ?? { tokens: this.capacity, last: now };
    const refilled = Math.min(
      this.capacity,
      b.tokens + ((now - b.last) / 1000) * this.refillPerSec,
    );
    if (refilled >= cost) {
      this.buckets.set(key, { tokens: refilled - cost, last: now });
      return { allowed: true, retryAfterMs: 0 };
    }
    this.buckets.set(key, { tokens: refilled, last: now });
    return {
      allowed: false,
      retryAfterMs: Math.ceil(((cost - refilled) / this.refillPerSec) * 1000),
    };
  }
}
