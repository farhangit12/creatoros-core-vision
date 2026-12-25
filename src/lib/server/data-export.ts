import { createServerFn } from "@tanstack/react-start";
import { isMissingTable } from "@/lib/server/personalization";
import { requireUserId } from "@/lib/server/require-user";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  account,
  agentRun,
  agentStep,
  aiAssets,
  aiConversations,
  aiGenerations,
  aiMemory,
  aiMessages,
  auditLog,
  creditLedger,
  files,
  plannerItems,
  projectActivity,
  projects,
  session,
  user,
  userCredits,
  userPersonalization,
  userSettings,
} from "@/db/schema";
import { recordAuditEvent } from "@/lib/server/audit-log";

// A user can export at most this many rows per table; the export says so if a table was cut off.
const ROW_LIMIT = 5000;

/**
 * GDPR-style "download my data": returns the signed-in user's own records as JSON.
 * Every query filters by userId. Secrets (password hashes, session tokens, 2FA secrets)
 * and derived data (embedding vectors) are deliberately not included.
 */
export const exportMyData = createServerFn({ method: "POST" }).handler(async () => {
  const userId = await requireUserId();

  const [profile] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      website: user.website,
      bio: user.bio,
      createdAt: user.createdAt,
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  const tables = {
    projects: db.select().from(projects).where(eq(projects.userId, userId)).limit(ROW_LIMIT),
    projectActivity: db
      .select()
      .from(projectActivity)
      .where(eq(projectActivity.userId, userId))
      .limit(ROW_LIMIT),
    plannerItems: db
      .select()
      .from(plannerItems)
      .where(eq(plannerItems.userId, userId))
      .limit(ROW_LIMIT),
    conversations: db
      .select()
      .from(aiConversations)
      .where(eq(aiConversations.userId, userId))
      .limit(ROW_LIMIT),
    messages: db.select().from(aiMessages).where(eq(aiMessages.userId, userId)).limit(ROW_LIMIT),
    generations: db
      .select()
      .from(aiGenerations)
      .where(eq(aiGenerations.userId, userId))
      .limit(ROW_LIMIT),
    assets: db.select().from(aiAssets).where(eq(aiAssets.userId, userId)).limit(ROW_LIMIT),
    files: db.select().from(files).where(eq(files.userId, userId)).limit(ROW_LIMIT),
    settings: db
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, userId))
      .limit(ROW_LIMIT),
    personalisation: db
      .select()
      .from(userPersonalization)
      .where(eq(userPersonalization.userId, userId))
      .limit(ROW_LIMIT)
      // No table means nothing was saved; the rest of the export must still arrive.
      .catch((error: unknown) => {
        if (isMissingTable(error)) return [];
        throw error;
      }),
    creditHistory: db
      .select()
      .from(creditLedger)
      .where(eq(creditLedger.userId, userId))
      .limit(ROW_LIMIT),
    memories: db
      .select()
      .from(aiMemory)
      .where(and(eq(aiMemory.userId, userId), isNull(aiMemory.deletedAt)))
      .limit(ROW_LIMIT),
    agentRuns: db.select().from(agentRun).where(eq(agentRun.userId, userId)).limit(ROW_LIMIT),
    plan: db
      .select({
        plan: userCredits.planId,
        balance: userCredits.balance,
        renewsAt: userCredits.renewsAt,
        subscriptionStatus: userCredits.subscriptionStatus,
      })
      .from(userCredits)
      .where(eq(userCredits.userId, userId))
      .limit(1),
    // Named columns only: the rest of these tables is what someone could sign in with.
    signInMethods: db
      .select({ provider: account.providerId, createdAt: account.createdAt })
      .from(account)
      .where(eq(account.userId, userId))
      .limit(ROW_LIMIT),
    signIns: db
      .select({
        ipAddress: session.ipAddress,
        browser: session.userAgent,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
      })
      .from(session)
      .where(eq(session.userId, userId))
      .limit(ROW_LIMIT),
    securityLog: db
      .select({
        event: auditLog.event,
        details: auditLog.metadata,
        ipAddress: auditLog.ipAddress,
        browser: auditLog.userAgent,
        createdAt: auditLog.createdAt,
      })
      .from(auditLog)
      .where(eq(auditLog.userId, userId))
      .limit(ROW_LIMIT),
    agentSteps: db.select().from(agentStep).where(eq(agentStep.userId, userId)).limit(ROW_LIMIT),
  };

  const entries = await Promise.all(
    Object.entries(tables).map(async ([name, query]) => [name, await query] as const),
  );
  const data = Object.fromEntries(entries);
  const truncated = entries.filter(([, rows]) => rows.length >= ROW_LIMIT).map(([name]) => name);

  await recordAuditEvent({ userId, event: "data_export" });
  // Returned as a JSON string (Dates become ISO strings) so it is trivially serializable for the browser download.
  return JSON.stringify(
    { exportedAt: new Date().toISOString(), profile: profile ?? null, truncated, data },
    null,
    2,
  );
});
