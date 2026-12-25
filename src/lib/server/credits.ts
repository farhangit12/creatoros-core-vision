import { createServerFn } from "@tanstack/react-start";
import { UserError } from "@/lib/errors";
import { requireUserId } from "@/lib/server/require-user";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { runInBackground } from "@/lib/server/execution-context";
import { assertStorageSpace, warnOwnerNearLimit } from "@/lib/server/free-limits";
import { db } from "@/db";
import { untilReset } from "@/lib/daily-reset";
import { DELETED_USE_EVENT, utcMidnightToday } from "@/lib/server/ai/generation-records";
import { aiGenerations, auditLog, creditLedger, userCredits } from "@/db/schema";
import { PLANS, creditsForTokens, planOf, type CreditEstimate } from "@/lib/credits";
import type { TokenUsage } from "@/lib/ai/types";
import { logger } from "@/lib/server/logger";
import { getExtraCredits, syncExtraCredits } from "@/lib/server/extra-credits";
import { syncPolarSubscriptionState } from "@/lib/server/polar-sync";

export type CreditAccountRecord = typeof userCredits.$inferSelect;

function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

export class InsufficientCreditsError extends UserError {
  constructor(
    public required: number,
    public available: number,
  ) {
    super(`Not enough credits — this needs ${required}, you have ${available}.`);
    this.name = "InsufficientCreditsError";
  }
}

/** The app's shared free allowance for today has reached the point where this plan pauses. */
export class SharedPoolError extends UserError {
  constructor(kind: "text" | "image") {
    super(
      `Today's free AI ${kind === "text" ? "writing" : "image"} allowance, shared by everyone, is almost used up, so it's paused on your plan. It starts again ${untilReset()}. You weren't charged.`,
    );
    this.name = "SharedPoolError";
  }
}

export class DailyCreditCapExceededError extends UserError {
  constructor(
    public cap: number,
    public spentToday: number,
  ) {
    super(
      `You've used ${spentToday} of your ${cap} credits for today. More unlock ${untilReset()}.`,
    );
    this.name = "DailyCreditCapExceededError";
  }
}

/** Mirrors settings.ts's loadOrCreateSettings pattern: lazily creates a
 * Free-tier account on first read, so an account created before the
 * databaseHooks wiring (or if that hook ever fails) is never left without a
 * balance row. */
async function loadOrCreateAccount(userId: string): Promise<CreditAccountRecord> {
  const [existing] = await db.select().from(userCredits).where(eq(userCredits.userId, userId));
  if (existing) {
    return existing;
  }
  const plan = PLANS.free;
  const grant = plan.monthlyCredits ?? 0;
  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(userCredits)
      .values({
        userId,
        planId: plan.id,
        balance: grant,
        renewsAt: addMonths(new Date(), 1),
      })
      .onConflictDoNothing()
      .returning();
    if (row) {
      await tx.insert(creditLedger).values({
        id: crypto.randomUUID(),
        userId,
        delta: grant,
        reason: "signup_bonus",
        balanceAfter: grant,
      });
    }
    return row;
  });
  if (created) {
    return created;
  }
  // Lost a create race to a concurrent request -- reread the row it created.
  const [row] = await db.select().from(userCredits).where(eq(userCredits.userId, userId));
  if (!row) {
    throw new Error("Failed to initialize credit account.");
  }
  return row;
}

const RECHECK_MS = 60 * 60 * 1000;

/** The paid period is over but no webhook said what happened (one can get lost). Ask Polar, at most
 * once an hour per user, so a cancelled plan can't stay active forever. */
async function refreshExpiredSubscription(
  account: CreditAccountRecord,
): Promise<CreditAccountRecord> {
  const [claimed] = await db
    .update(userCredits)
    .set({ updatedAt: new Date() })
    .where(
      and(
        eq(userCredits.userId, account.userId),
        lte(userCredits.updatedAt, new Date(Date.now() - RECHECK_MS)),
      ),
    )
    .returning({ userId: userCredits.userId });
  if (!claimed) return account;
  try {
    await syncPolarSubscriptionState(account.userId);
  } catch (error) {
    logger.error("Subscription check failed", { userId: account.userId }, error);
    return account;
  }
  return loadOrCreateAccount(account.userId);
}

async function applyMonthlyResetIfDue(account: CreditAccountRecord): Promise<CreditAccountRecord> {
  if (new Date() < new Date(account.renewsAt)) {
    return account;
  }
  // Polar-subscribed accounts renew via real payments, synced by
  // syncPolarSubscriptionState (webhook or checkout-return page) -- never
  // via this lazy time-based guess. Free-tier accounts (no subscription)
  // are unaffected and keep resetting exactly as before.
  if (account.polarSubscriptionId) {
    return refreshExpiredSubscription(account);
  }
  const grant = planOf(account.planId).monthlyCredits ?? account.balance;
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(userCredits)
      .set({
        balance: grant,
        renewsAt: addMonths(new Date(), 1),
        updatedAt: new Date(),
      })
      .where(and(eq(userCredits.userId, account.userId), lte(userCredits.renewsAt, new Date())))
      .returning();
    if (!updated) {
      // A concurrent request already reset this account; don't grant twice.
      const [current] = await tx
        .select()
        .from(userCredits)
        .where(eq(userCredits.userId, account.userId));
      return current ?? account;
    }
    await tx.insert(creditLedger).values({
      id: crypto.randomUUID(),
      userId: account.userId,
      delta: grant - account.balance,
      reason: "monthly_reset",
      balanceAfter: updated.balance,
    });
    return updated;
  });
}

/** Lazy-reset-aware balance getter -- no cron needed. Every read checks
 * whether the account's renewsAt has passed and resets it in place first. */
export async function getOrInitCreditAccount(userId: string): Promise<CreditAccountRecord> {
  const account = await loadOrCreateAccount(userId);
  return applyMonthlyResetIfDue(account);
}

export const getCreditBalance = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  await releaseStaleHolds(userId);
  const account = await getOrInitCreditAccount(userId);
  const [spentToday, extraCredits] = await Promise.all([
    getTodaysCreditSpend(db, userId),
    getExtraCredits(db, userId),
  ]);
  return {
    ...account,
    spentToday,
    dailyCredits: planOf(account.planId).dailyCredits,
    extraCredits,
    /** What can be spent right now. */
    available: includedCredits(account, spentToday) + extraCredits,
  };
});

/** What the plan itself still covers now: what is left of today's share, or the balance if that is less. */
function includedCredits(
  account: Pick<CreditAccountRecord, "planId" | "balance">,
  spentToday: number,
): number {
  const { dailyCredits, monthlyCredits } = planOf(account.planId);
  const leftToday = Math.max(0, dailyCredits - spentToday);
  return monthlyCredits === null ? leftToday : Math.min(account.balance, leftToday);
}

/** Called from the Billing page on `?checkout=success` so the UI reflects a
 * new plan immediately instead of waiting on webhook lag -- the webhook
 * (auth.ts) calls syncPolarSubscriptionState directly for the same reason
 * on the real event path; this is just the client-triggered fallback. */
export const syncPolarStateAction = createServerFn({ method: "POST" }).handler(async () => {
  const userId = await requireUserId();
  await syncPolarSubscriptionState(userId);
  await syncExtraCredits(userId);
  return getOrInitCreditAccount(userId);
});

/** Called from better-auth's databaseHooks.user.create.after (auth.ts) --
 * covers both email/password and Google OAuth signups, since both create a
 * `user` row through the same path. Safe to call redundantly; loadOrCreate
 * is idempotent. */
export async function initCreditAccountForNewUser(userId: string): Promise<void> {
  await loadOrCreateAccount(userId);
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const SPEND_REASONS = [
  "ai_generation",
  "image_generation",
  "agent_step",
  "knowledge_index",
] as const;
type SpendReason = (typeof SPEND_REASONS)[number];
// A charge starts as "<reason>_hold" and becomes "<reason>" when the work ends.
const HOLD_REASONS = SPEND_REASONS.map((reason) => `${reason}_hold`);
const COUNTED_REASONS = [
  ...HOLD_REASONS,
  ...SPEND_REASONS.flatMap((reason) => [reason, `${reason}_refund`]),
];

/** Credits spent since then, from the ledger, net of what was given back. */
export async function getCreditSpend(
  executor: Tx | typeof db,
  userId: string,
  since: Date,
): Promise<number> {
  const [row] = await executor
    .select({ value: sql<number>`COALESCE(SUM(-${creditLedger.delta}), 0)` })
    .from(creditLedger)
    .where(
      and(
        eq(creditLedger.userId, userId),
        inArray(creditLedger.reason, COUNTED_REASONS),
        gte(creditLedger.createdAt, since),
      ),
    );
  // A charge from just before midnight can be given back just after it.
  return Math.max(0, Number(row?.value ?? 0));
}

const getTodaysCreditSpend = (executor: Tx | typeof db, userId: string) =>
  getCreditSpend(executor, userId, utcMidnightToday());

export type CreditHold = {
  ledgerId: string;
  userId: string;
  reason: SpendReason;
  /** Everything held: from the plan first, then `extra` from bought credits. */
  held: number;
  extra: number;
  /** False on an unlimited plan: the use is recorded for the daily share, but the balance stays. */
  fromBalance: boolean;
};

const extraRowId = (ledgerId: string) => `${ledgerId}:extra`;

/** Takes the most the work can cost BEFORE the AI call; settleCredits gives the unused part back. With less
 * left than that, everything left is held, as long as it covers what the work usually costs. The account
 * row is locked, so parallel requests can't start more work than the credits cover. */
export async function holdCredits(
  userId: string,
  estimate: CreditEstimate,
  reason: SpendReason,
): Promise<CreditHold> {
  await releaseStaleHolds(userId);
  const { planId } = await getOrInitCreditAccount(userId);
  if (reason === "ai_generation" || reason === "agent_step") await assertSharedPool("text", planId);
  return db.transaction(async (tx) => {
    const [account] = await tx
      .select()
      .from(userCredits)
      .where(eq(userCredits.userId, userId))
      .for("update");
    if (!account) throw new Error("Credit account not found.");
    const { dailyCredits, monthlyCredits } = planOf(account.planId);
    const fromBalance = monthlyCredits !== null;
    const spentToday = await getTodaysCreditSpend(tx, userId);
    const extraLeft = await getExtraCredits(tx, userId);
    const included = includedCredits(account, spentToday);
    if (included + extraLeft < estimate.typical) {
      const total = account.balance + extraLeft;
      if (fromBalance && total < estimate.typical) {
        throw new InsufficientCreditsError(estimate.typical, total);
      }
      throw new DailyCreditCapExceededError(dailyCredits, spentToday);
    }

    const held = Math.min(estimate.max, included + extraLeft);
    const extra = Math.max(0, held - included);
    const balanceAfter = account.balance - (fromBalance ? held - extra : 0);
    await tx
      .update(userCredits)
      .set({ balance: balanceAfter, updatedAt: new Date() })
      .where(eq(userCredits.userId, userId));
    const ledgerId = crypto.randomUUID();
    await tx.insert(creditLedger).values({
      id: ledgerId,
      userId,
      delta: extra - held,
      reason: `${reason}_hold`,
      balanceAfter,
    });
    if (extra > 0) {
      await tx.insert(creditLedger).values({
        id: extraRowId(ledgerId),
        userId,
        delta: -extra,
        reason: "extra_use_hold",
        balanceAfter: extraLeft - extra,
      });
    }
    return { ledgerId, userId, reason, held, extra, fromBalance };
  });
}

/** Ends a hold: `used` credits are kept (never more than were held) and the rest goes back, bought credits
 * first. A hold ends once; a second call changes nothing. */
export async function settleCredits(
  hold: CreditHold,
  used: number,
  generationId: string | null = null,
): Promise<number> {
  const { userId, ledgerId, reason, held, extra } = hold;
  const charged = Math.min(used, held);
  const unusedExtra = Math.min(extra, held - charged);
  const unusedIncluded = held - charged - unusedExtra;
  await db.transaction(async (tx) => {
    const end = (id: string, from: string) =>
      tx
        .update(creditLedger)
        .set({ reason: from, generationId })
        .where(
          and(
            eq(creditLedger.id, id),
            eq(creditLedger.userId, userId),
            eq(creditLedger.reason, `${from}_hold`),
          ),
        )
        .returning({ id: creditLedger.id });
    const [open] = await end(ledgerId, reason);
    if (!open) return;
    if (extra > 0) await end(extraRowId(ledgerId), "extra_use");
    if (unusedIncluded > 0) {
      const [updated] = await tx
        .update(userCredits)
        .set({
          balance: sql`${userCredits.balance} + ${hold.fromBalance ? unusedIncluded : 0}`,
          updatedAt: new Date(),
        })
        .where(eq(userCredits.userId, userId))
        .returning();
      if (!updated) return;
      await tx.insert(creditLedger).values({
        id: crypto.randomUUID(),
        userId,
        delta: unusedIncluded,
        reason: `${reason}_refund`,
        generationId,
        balanceAfter: updated.balance,
      });
    }
    if (unusedExtra > 0) {
      await tx.insert(creditLedger).values({
        id: crypto.randomUUID(),
        userId,
        delta: unusedExtra,
        reason: "extra_use_refund",
        generationId,
        balanceAfter: (await getExtraCredits(tx, userId)) + unusedExtra,
      });
    }
  });
  return charged;
}

/** Longer than any request can run (Vercel stops them after 5 minutes at most). */
const STALE_HOLD_MS = 15 * 60_000;

/** Gives back what was held by work that never ended because its server stopped. Runs when the person next
 * opens the app or uses AI, so it needs no scheduled job. */
async function releaseStaleHolds(userId: string): Promise<void> {
  const rows = await db
    .select({ id: creditLedger.id, delta: creditLedger.delta, reason: creditLedger.reason })
    .from(creditLedger)
    .where(
      and(
        eq(creditLedger.userId, userId),
        inArray(creditLedger.reason, [...HOLD_REASONS, "extra_use_hold"]),
        lte(creditLedger.createdAt, new Date(Date.now() - STALE_HOLD_MS)),
      ),
    )
    .limit(100);
  if (rows.length === 0) return;
  const { planId } = await loadOrCreateAccount(userId);
  const deltas = new Map(rows.map((row) => [row.id, row.delta]));
  for (const row of rows) {
    const reason = SPEND_REASONS.find((r) => row.reason === `${r}_hold`);
    if (!reason) continue; // the bought part goes back together with its main row
    const extra = -(deltas.get(extraRowId(row.id)) ?? 0);
    await releaseCredits({
      ledgerId: row.id,
      userId,
      reason,
      held: extra - row.delta,
      extra,
      fromBalance: planOf(planId).monthlyCredits !== null,
    });
  }
}

/** For work that failed: gives everything back. Never throws, so the real error still reaches the user. */
export async function releaseCredits(hold: CreditHold): Promise<void> {
  await settleCredits(hold, 0).catch((error: unknown) => {
    logger.error("Credit refund failed", { userId: hold.userId, held: hold.held }, error);
  });
}

type ChargedResult = { generation: { id: string; usage: TokenUsage | null } };

/** Runs one AI generation that costs credits: the most it can cost is held first, then only what it really
 * used is kept. Failed or stopped work costs nothing. */
export async function withCredits<T extends ChargedResult>(
  userId: string,
  estimate: CreditEstimate,
  work: () => Promise<T>,
  reason: "ai_generation" | "image_generation" = "ai_generation",
): Promise<T> {
  const hold = await holdCredits(userId, estimate, reason);
  let result: T;
  try {
    result = await work();
  } catch (error) {
    await releaseCredits(hold);
    throw error;
  }
  const { id, usage } = result.generation;
  // Images have a fixed price. A text provider that reported no tokens is charged the usual cost.
  const used = usage?.totalTokens ? creditsForTokens(usage.totalTokens) : estimate.typical;
  // The work is done and saved: a failure here must not turn it into an error.
  await settleCredits(hold, used, id).catch((error: unknown) => {
    logger.error("Settling credits failed", { userId, held: hold.held }, error);
  });
  return result;
}

// Cloudflare's free plan gives the whole account 10,000 neurons a day, priced at $0.011 per 1,000, so
// today's recorded image cost (costMicros, see ai/image-size.ts) measures how much of it is used. A 1024px
// image is ~104 neurons: about 86 images a day across all users. 10% is kept for embeddings.
const DAILY_IMAGE_BUDGET_MICROS = 10_000 * 11 * 0.9;
// Groq's free plan: about 200,000 tokens a day for each model, and two models do nearly all the work
// (ai/registry.ts). Set DAILY_TEXT_TOKENS if the Groq console shows another limit.
const DAILY_TEXT_TOKENS = Number(process.env["DAILY_TEXT_TOKENS"]) || 400_000;

/** Pauses AI for a plan once the shared free allowance is nearly used, instead of letting requests fail at
 * the provider. Free pauses first, Scale last (PLANS.sharedPoolStop). Deleted creations still count. */
async function assertSharedPool(kind: "text" | "image", planId: string): Promise<void> {
  const image = kind === "image";
  const deletedKey = image ? "micros" : "tokens";
  const [[kept], [deleted]] = await Promise.all([
    db
      .select({
        value: sql<number>`COALESCE(SUM(${image ? aiGenerations.costMicros : aiGenerations.totalTokens}), 0)`,
      })
      .from(aiGenerations)
      .where(
        and(
          eq(aiGenerations.provider, image ? "cloudflare" : "groq"),
          eq(aiGenerations.status, "completed"),
          gte(aiGenerations.createdAt, utcMidnightToday()),
        ),
      ),
    db
      .select({
        value: sql<number>`COALESCE(SUM((${auditLog.metadata}->>${deletedKey})::bigint), 0)`,
      })
      .from(auditLog)
      .where(
        and(eq(auditLog.event, DELETED_USE_EVENT), gte(auditLog.createdAt, utcMidnightToday())),
      ),
  ]);
  const used =
    (Number(kept?.value ?? 0) + Number(deleted?.value ?? 0)) /
    (image ? DAILY_IMAGE_BUDGET_MICROS : DAILY_TEXT_TOKENS);
  runInBackground(
    warnOwnerNearLimit(kind === "image" ? "Cloudflare AI images" : "Groq AI text", used, "day"),
  );
  if (used >= planOf(planId).sharedPoolStop) throw new SharedPoolError(kind);
}

export async function assertImageCapacity(planId: string): Promise<void> {
  await assertStorageSpace("files");
  await assertSharedPool("image", planId);
}
