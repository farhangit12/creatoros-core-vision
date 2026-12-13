import { RateLimiter } from "@/lib/ds/rate-limit";

// Burst of 10 AI generations, then ~1 every 3s per user. Layered under (not
// instead of) credits: credits cap total spend, this caps request rate.
// shortcut: per serverless instance, so the effective ceiling is per warm
// instance; move to a DB/Redis-backed limiter if abuse shows up in logs.
const aiLimiter = new RateLimiter(10, 1 / 3);

export function enforceAiRateLimit(userId: string): void {
  const { allowed, retryAfterMs } = aiLimiter.take(userId);
  if (!allowed) {
    throw new Error(`Too many requests. Try again in ${Math.ceil(retryAfterMs / 1000)}s.`);
  }
}
