import { sql } from "drizzle-orm";
import { UserError } from "@/lib/errors";
import { db } from "@/db";
import { rateLimit } from "@/db/schema";
import { RateLimiter } from "@/lib/ds/rate-limit";
import { logger } from "@/lib/server/logger";

// Two layers, both under (not instead of) credits: credits cap total spend, these cap request rate.
// 1) Per-instance token bucket: stops an obvious burst without touching the database.
const aiLimiter = new RateLimiter(10, 1 / 3);
// 2) Shared fixed-window counter in Postgres, so the limit holds across all serverless instances.
//    Reuses better-auth's `rateLimit` table with our own "ai:<userId>" keys (id = key, so it upserts atomically).
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 30;

function tooMany(retryAfterMs: number): Error {
  return new UserError(
    `Too many requests. Try again in ${Math.max(1, Math.ceil(retryAfterMs / 1000))}s.`,
  );
}

export async function enforceAiRateLimit(userId: string): Promise<void> {
  const burst = aiLimiter.take(userId);
  if (!burst.allowed) throw tooMany(burst.retryAfterMs);

  const key = `ai:${userId}`;
  const now = Date.now();
  const windowOpen = sql`${rateLimit.lastRequest} >= ${now - WINDOW_MS}`;
  try {
    const [row] = await db
      .insert(rateLimit)
      .values({ id: key, key, count: 1, lastRequest: now })
      .onConflictDoUpdate({
        target: rateLimit.id,
        set: {
          count: sql`CASE WHEN ${windowOpen} THEN ${rateLimit.count} + 1 ELSE 1 END`,
          lastRequest: sql`CASE WHEN ${windowOpen} THEN ${rateLimit.lastRequest} ELSE ${now} END`,
        },
      })
      .returning({ count: rateLimit.count, windowStart: rateLimit.lastRequest });
    if (row && row.count > MAX_PER_WINDOW) throw tooMany(row.windowStart + WINDOW_MS - now);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Too many requests")) throw error;
    // Fail open: a database hiccup must not block every AI call; credits still cap spend.
    logger.warn("Shared AI rate limiter unavailable; allowing request", {
      reason: error instanceof Error ? error.message : "unknown",
    });
  }
}
