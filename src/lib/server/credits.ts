import { createServerFn } from "@tanstack/react-start";
import { UserError } from "@/lib/errors";
import { requireUserId } from "@/lib/server/require-user";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { runInBackground } from "@/lib/server/execution-context";
import { assertStorageSpace, warnOwnerNearLimit } from "@/lib/server/free-limits";
import { db } from "@/db";
import { aiGenerations, creditLedger, userCredits } from "@/db/schema";
import { PLANS, type PlanId } from "@/lib/credits";
import { logger } from "@/lib/server/logger";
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

export class DailyImageCapacityError extends UserError {
  constructor() {
    super(
      "We've hit today's shared image-generation capacity across all users. It resets at midnight UTC — try Script Studio or Chat in the meantime.",
    );
    this.name = "DailyImageCapacityError";
  }
}

export class DailyCreditCapExceededError extends UserError {
  constructor(
    public cap: number,
    public spentToday: number,
  ) {
    super(
      `You've used ${spentToday} of your ${cap} daily credits — this fair-use limit resets at midnight UTC.`,
    );
    this.name = "DailyCreditCapExceededError";
  }
}

// Fair-use ceiling for unlimited (Scale) accounts, so one user can't take the whole shared free AI
// quota for the day.
const SCALE_DAILY_CREDIT_CAP = Number(process.env["SCALE_DAILY_CREDIT_CAP"]) || 500;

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
  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(userCredits)
      .values({
        userId,
        planId: plan.id,
        balance: plan.monthlyCredits,
        renewsAt: addMonths(new Date(), 1),
      })
      .onConflictDoNothing()
      .returning();
    if (row) {
      await tx.insert(creditLedger).values({
        id: crypto.randomUUID(),
        userId,
        delta: plan.monthlyCredits,
        reason: "signup_bonus",
        balanceAfter: plan.monthlyCredits,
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
  const plan = PLANS[account.planId as PlanId] ?? PLANS.free;
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(userCredits)
      .set({
        balance: plan.monthlyCredits,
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
      delta: plan.monthlyCredits - account.balance,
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
  return getOrInitCreditAccount(userId);
});

/** Called from the Billing page on `?checkout=success` so the UI reflects a
 * new plan immediately instead of waiting on webhook lag -- the webhook
 * (auth.ts) calls syncPolarSubscriptionState directly for the same reason
 * on the real event path; this is just the client-triggered fallback. */
export const syncPolarStateAction = createServerFn({ method: "POST" }).handler(async () => {
  const userId = await requireUserId();
  await syncPolarSubscriptionState(userId);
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

/** Credits spent today (UTC), from the ledger, net of refunds. */
async function getTodaysCreditSpend(tx: Tx, userId: string): Promise<number> {
  const [row] = await tx
    .select({ value: sql<number>`COALESCE(SUM(-${creditLedger.delta}), 0)` })
    .from(creditLedger)
    .where(
      and(
        eq(creditLedger.userId, userId),
        inArray(creditLedger.reason, [
          "ai_generation",
          "ai_generation_refund",
          "agent_step",
          "agent_step_refund",
        ]),
        gte(creditLedger.createdAt, utcMidnightToday()),
      ),
    );
  return Number(row?.value ?? 0);
}

/** Takes the credits BEFORE the AI call and returns the ledger row id. The account row is locked, so
 * parallel requests are charged one at a time and can't start more work than the balance covers.
 * Unlimited plans (Scale) keep their balance but stop at SCALE_DAILY_CREDIT_CAP. */
export async function chargeCredits(params: {
  userId: string;
  cost: number;
  reason: string;
}): Promise<string> {
  const { userId, cost, reason } = params;
  await getOrInitCreditAccount(userId);
  return db.transaction(async (tx) => {
    const [account] = await tx
      .select()
      .from(userCredits)
      .where(eq(userCredits.userId, userId))
      .for("update");
    if (!account) throw new Error("Credit account not found.");
    let balanceAfter = account.balance;
    if (PLANS[account.planId as PlanId]?.unlimited) {
      const spentToday = await getTodaysCreditSpend(tx, userId);
      if (spentToday + cost > SCALE_DAILY_CREDIT_CAP) {
        throw new DailyCreditCapExceededError(SCALE_DAILY_CREDIT_CAP, spentToday);
      }
    } else {
      if (account.balance < cost) throw new InsufficientCreditsError(cost, account.balance);
      balanceAfter -= cost;
      await tx
        .update(userCredits)
        .set({ balance: balanceAfter, updatedAt: new Date() })
        .where(eq(userCredits.userId, userId));
    }
    const id = crypto.randomUUID();
    await tx.insert(creditLedger).values({ id, userId, delta: -cost, reason, balanceAfter });
    return id;
  });
}

/** Runs one AI generation that costs credits: charged first, refunded if it fails or is stopped.
 * shortcut: a server killed mid-generation never refunds; needs a cleanup job if that shows up. */
export async function withCredits<T extends { generation: { id: string } }>(
  userId: string,
  cost: number,
  work: () => Promise<T>,
): Promise<T> {
  const ledgerId = await chargeCredits({ userId, cost, reason: "ai_generation" });
  let result: T;
  try {
    result = await work();
  } catch (error) {
    await refundCredits({ userId, cost, reason: "ai_generation_refund" }).catch(
      (refundError: unknown) => {
        logger.error("Credit refund failed", { userId, cost }, refundError);
      },
    );
    throw error;
  }
  await db
    .update(creditLedger)
    .set({ generationId: result.generation.id })
    .where(and(eq(creditLedger.id, ledgerId), eq(creditLedger.userId, userId)));
  return result;
}

/** Gives back credits for a charge whose work failed (e.g. an agent planner call
 * that errored or timed out). Writes a positive ledger row; unlimited plans have
 * no stored balance to restore, so only the ledger row is written. */
export async function refundCredits(params: {
  userId: string;
  cost: number;
  reason: string;
}): Promise<void> {
  const account = await getOrInitCreditAccount(params.userId);
  if (PLANS[account.planId as PlanId]?.unlimited) {
    await db.insert(creditLedger).values({
      id: crypto.randomUUID(),
      userId: params.userId,
      delta: params.cost,
      reason: params.reason,
      generationId: null,
      balanceAfter: account.balance,
    });
    return;
  }
  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(userCredits)
      .set({ balance: sql`${userCredits.balance} + ${params.cost}`, updatedAt: new Date() })
      .where(eq(userCredits.userId, params.userId))
      .returning();
    if (!updated) return;
    await tx.insert(creditLedger).values({
      id: crypto.randomUUID(),
      userId: params.userId,
      delta: params.cost,
      reason: params.reason,
      generationId: null,
      balanceAfter: updated.balance,
    });
  });
}

// Cloudflare's free plan gives the whole account 10,000 neurons a day, priced at $0.011 per 1,000, so
// today's recorded image cost (costMicros, see ai/cost.ts) measures how much of it is used. A 1024px
// image is ~104 neurons: about 96 images a day across all users. 10% is kept for embeddings.
const FREE_DAILY_NEURONS = 10_000;
const MICROS_PER_NEURON = 11;
const DAILY_IMAGE_BUDGET_MICROS = FREE_DAILY_NEURONS * MICROS_PER_NEURON * 0.9;

function utcMidnightToday(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Stops image generation for everyone once the shared free quota is nearly used, instead of letting
 * requests fail at the provider. shortcut: deleting creations lowers the total; needs its own counter
 * table if that matters. */
export async function checkGlobalImageCapacity(): Promise<void> {
  await assertStorageSpace("files");
  const [row] = await db
    .select({ micros: sql<number>`COALESCE(SUM(${aiGenerations.costMicros}), 0)` })
    .from(aiGenerations)
    .where(
      and(
        inArray(aiGenerations.feature, ["image-studio", "thumbnail-studio"]),
        eq(aiGenerations.status, "completed"),
        gte(aiGenerations.createdAt, utcMidnightToday()),
      ),
    );
  const used = Number(row?.micros ?? 0) / DAILY_IMAGE_BUDGET_MICROS;
  runInBackground(warnOwnerNearLimit("Cloudflare AI images", used, "day"));
  if (used >= 1) {
    throw new DailyImageCapacityError();
  }
}
