import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { sendLimitWarningEmail } from "@/lib/server/email";
import { runInBackground } from "@/lib/server/execution-context";
import { getStorageCredits } from "@/lib/server/files-storage";
import { logger } from "@/lib/server/logger";

/**
 * Watches the free allowances of the services this app runs on. The owner gets one email at 80% and one at
 * 95% per period; storage stops taking new content at 95%. Every check fails open: a broken check must not
 * break the app. Limits and where they come from: docs/OPERATIONS.md, "Free limits".
 */
const WARN_AT = 0.8;
const FULL_AT = 0.95;
const NEON_FREE_BYTES = 1024 ** 3;

/** `used` is the share of the allowance that is gone, 0 to 1. `period` is how often the allowance resets. */
export async function warnOwnerNearLimit(
  service: string,
  used: number,
  period: "day" | "month",
): Promise<void> {
  if (!(used >= WARN_AT)) return;
  const percent = Math.min(100, Math.floor(used * 100));
  const date = new Date().toISOString().slice(0, period === "day" ? 10 : 7);
  try {
    // The fixed id makes this a claim: only the first request per level and period sends the email.
    const claimed = await db
      .insert(auditLog)
      .values({
        id: `free-limit:${service}:${used >= FULL_AT ? "full" : "near"}:${date}`,
        event: "free_limit_warning",
        metadata: { service, percent },
      })
      .onConflictDoNothing()
      .returning({ id: auditLog.id });
    if (claimed.length === 0) return;
    // Logged first, so the warning still reaches the logs if the email cannot be sent.
    logger.warn("Free limit nearly used", { service, percent });
    await sendLimitWarningEmail({ service, percent, period });
  } catch (error) {
    logger.error("Failed to send a free-limit warning", { service, percent }, error);
  }
}

/** Reads the daily allowance from an AI provider's response headers, or from its "per day" limit error. */
export function warnIfProviderNearLimit(
  service: string,
  response: Response,
  errorMessage: string,
): void {
  const limit = Number(response.headers.get("x-ratelimit-limit-requests"));
  const remaining = response.headers.get("x-ratelimit-remaining-requests");
  const dailyLimitHit = response.status === 429 && isDailyLimitMessage(errorMessage);
  const used = dailyLimitHit
    ? 1
    : limit > 0 && remaining !== null
      ? 1 - Number(remaining) / limit
      : 0;
  if (used >= WARN_AT) runInBackground(warnOwnerNearLimit(service, used, "day"));
}

export const isDailyLimitMessage = (message: string) => /per[- ]day|daily/i.test(message);

type StorageUse = { database: number; files: number };
const CACHE_MS = 10 * 60_000;
let cached: { at: number; use: Promise<StorageUse> } | undefined;

async function readStorageUse(): Promise<StorageUse> {
  const [database, files] = await Promise.allSettled([
    db.execute(sql`select pg_database_size(current_database())::float8 as bytes`),
    getStorageCredits(),
  ]);
  for (const result of [database, files])
    if (result.status === "rejected")
      logger.warn("Free-limit check failed", {
        reason: result.reason instanceof Error ? result.reason.message : "unknown",
      });
  return {
    database:
      database.status === "fulfilled"
        ? z.coerce.number().parse(database.value.rows[0]?.["bytes"]) / NEON_FREE_BYTES
        : 0,
    files: files.status === "fulfilled" ? files.value : 0,
  };
}

/** Warns the owner when storage runs low. Cached for 10 minutes per server instance. */
export async function checkStorageLimits(): Promise<StorageUse> {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    cached = { at: Date.now(), use: readStorageUse() };
    const use = await cached.use;
    runInBackground(
      Promise.all([
        warnOwnerNearLimit("Neon database storage", use.database, "month"),
        warnOwnerNearLimit("Cloudinary file storage", use.files, "month"),
      ]),
    );
  }
  return cached.use;
}

// Neon's free plan: 100 compute hours a month, counted at a quarter of a unit (its smallest size, which the
// owner sets as the maximum), so 400 hours awake. It sleeps after 5 idle minutes.
const FREE_AWAKE_MINUTES = 400 * 60;
const SLEEP_AFTER_MINUTES = 5;
const AWAKE_CHECK_MS = 10 * 60_000;
let awakeCheckedAt = 0;

/** Estimates how much of the month's free database time is gone and warns the owner. Neon starts a fresh
 * Postgres each time it wakes, so its start time tells one awake stretch from the next; each stretch is one
 * audit_log row holding its length so far. Call it right after a query, when the database is awake anyway. */
export async function trackDatabaseHours(): Promise<void> {
  if (Date.now() - awakeCheckedAt < AWAKE_CHECK_MS) return;
  awakeCheckedAt = Date.now();
  try {
    const { rows } = await db.execute(sql`
      with stretch as (
        select greatest(pg_postmaster_start_time(), date_trunc('month', now())) as started
      ), saved as (
        insert into audit_log (id, event, metadata, "createdAt")
        select 'db-awake:' || extract(epoch from started)::bigint, 'database_awake',
          jsonb_build_object('minutes', ceil(extract(epoch from now() - started) / 60)), started
        from stretch
        on conflict (id) do update set metadata = excluded.metadata
        returning id, metadata
      )
      select coalesce(sum(minutes + ${SLEEP_AFTER_MINUTES}::int), 0)::float8 as minutes from (
        select (metadata->>'minutes')::float8 as minutes from saved
        union all
        select (metadata->>'minutes')::float8 from audit_log
        where event = 'database_awake' and "createdAt" >= date_trunc('month', now())
          and id not in (select id from saved)
      ) stretches`);
    const minutes = z.coerce.number().parse(rows[0]?.["minutes"]);
    await warnOwnerNearLimit("Neon database hours", minutes / FREE_AWAKE_MINUTES, "month");
  } catch (error) {
    logger.warn("Database hours check failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
  }
}

/** Call before accepting an upload, creating an image or indexing a file. */
export async function assertStorageSpace(kind: keyof StorageUse): Promise<void> {
  if ((await checkStorageLimits())[kind] >= FULL_AT) {
    throw new UserError(
      kind === "files"
        ? "File storage is full right now, so new uploads and images are paused. Everything you've saved is safe."
        : "Storage is full right now, so new files can't be added to the knowledge base. Everything you've saved is safe.",
    );
  }
}
