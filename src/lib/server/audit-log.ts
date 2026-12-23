import { lt } from "drizzle-orm";
import { db } from "@/db";
import { logger } from "@/lib/server/logger";
import { auditLog } from "@/db/schema";

/**
 * Writes to the `audit_log` table that has existed in the schema since the
 * auth/DB foundation phase but was never actually written to anywhere --
 * every sensitive account/billing operation now records a real row here
 * instead of that table being dead weight. Best-effort: a logging failure
 * must never block the real operation it's describing.
 */
export async function recordAuditEvent(params: {
  userId: string | null;
  event: string;
  metadata?: Record<string, unknown>;
  request?: Request;
}): Promise<void> {
  try {
    await db.insert(auditLog).values({
      id: crypto.randomUUID(),
      userId: params.userId,
      event: params.event,
      metadata: params.metadata ?? null,
      ipAddress:
        params.request?.headers.get("x-real-ip") ??
        params.request?.headers.get("x-forwarded-for") ??
        null,
      userAgent: params.request?.headers.get("user-agent") ?? null,
    });
  } catch (error) {
    logger.error("Failed to record audit event", { event: params.event }, error);
  }
}

/** The log holds IP addresses, so entries are kept for 90 days only (owner decision, 2026-12-23). */
const AUDIT_LOG_RETENTION_DAYS = 90;

/** Permanently deletes security log entries past the retention period. Runs after each sign-in. */
export async function deleteOldAuditEvents(): Promise<void> {
  const cutoff = new Date(Date.now() - AUDIT_LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  try {
    await db.delete(auditLog).where(lt(auditLog.createdAt, cutoff));
  } catch (error) {
    logger.error("Failed to delete old audit events", undefined, error);
  }
}
