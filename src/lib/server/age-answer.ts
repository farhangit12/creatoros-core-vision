import { eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLog } from "@/db/schema";
import type { AgeAnswer } from "@/lib/age";
import { AGE_EVENT } from "@/lib/server/audit-log";

// One row per person with a fixed id: found by its key, and a second answer can't replace the first.
const rowId = (userId: string) => `age:${userId}`;

export async function readAgeAnswer(userId: string): Promise<AgeAnswer | undefined> {
  const [row] = await db
    .select({ metadata: auditLog.metadata })
    .from(auditLog)
    .where(eq(auditLog.id, rowId(userId)))
    .limit(1);
  if (!row) return undefined;
  return (row.metadata as { answer?: unknown } | null)?.answer === "ok" ? "ok" : "too-young";
}

/** Keeps the answer only, never the date of birth. Returns the answer that counts: the first one. */
export async function saveAgeAnswer(userId: string, answer: AgeAnswer): Promise<AgeAnswer> {
  await db
    .insert(auditLog)
    .values({ id: rowId(userId), userId, event: AGE_EVENT, metadata: { answer } })
    .onConflictDoNothing();
  return (await readAgeAnswer(userId)) ?? answer;
}

export async function deleteAgeAnswer(userId: string): Promise<void> {
  await db.delete(auditLog).where(eq(auditLog.id, rowId(userId)));
}
