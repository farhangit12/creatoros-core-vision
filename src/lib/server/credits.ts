import { createServerFn } from "@tanstack/react-start";
import { UserError } from "@/lib/errors";
import { requireUserId } from "@/lib/server/require-user";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { aiGenerations, creditLedger, userCredits } from "@/db/schema";
import { PLANS, type PlanId } from "@/lib/credits";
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
      .values({ userId, planId: plan.id, balance: plan.monthlyCredits, renewsAt: addMonths(new Date(), 1) })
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

async function applyMonthlyResetIfDue(account: CreditAccountRecord): Promise<CreditAccountRecord> {
  if (new Date() < new Date(account.renewsAt)) {
    return account;
  }
  // Polar-subscribed accounts renew via real payments, synced by
  // syncPolarSubscriptionState (webhook or checkout-return page) -- never
  // via this lazy time-based guess. Free-tier accounts (no subscription)
  // are unaffected and keep resetting exactly as before.
  if (account.polarSubscriptionId) {
    return account;
  }
  const plan = PLANS[account.planId as PlanId] ?? PLANS.free;
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(userCredits)
      .set({ balance: plan.monthlyCredits, renewsAt: addMonths(new Date(), 1), updatedAt: new Date() })
      .where(and(eq(userCredits.userId, account.userId), lte(userCredits.renewsAt, new Date())))
      .returning();
    if (!updated) {
      // A concurrent request already reset this account; don't grant twice.
      const [current] = await tx.select().from(userCredits).where(eq(userCredits.userId, account.userId));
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

/** Credits spent today (UTC), from the ledger. Agent steps count too, net of refunds. */
async function getTodaysCreditSpend(userId: string): Promise<number> {
  const [row] = await db
    .select({ value: sql<number>`COALESCE(SUM(-${creditLedger.delta}), 0)` })
    .from(creditLedger)
    .where(
      and(
        eq(creditLedger.userId, userId),
        inArray(creditLedger.reason, ["ai_generation", "agent_step", "agent_step_refund"]),
        gte(creditLedger.createdAt, utcMidnightToday()),
      ),
    );
  return Number(row?.value ?? 0);
}

/** Throws InsufficientCreditsError if the balance can't cover cost. Call
 * this BEFORE the AI provider call so a doomed request never spends free-
 * tier request budget on output that gets discarded. Unlimited plans (Scale)
 * skip the balance check but are still subject to SCALE_DAILY_CREDIT_CAP, a
 * per-user fair-use ceiling (see DailyCreditCapExceededError above). */
export async function checkAndReserveCredits(userId: string, cost: number): Promise<void> {
  const account = await getOrInitCreditAccount(userId);
  if (PLANS[account.planId as PlanId]?.unlimited) {
    const spentToday = await getTodaysCreditSpend(userId);
    if (spentToday + cost > SCALE_DAILY_CREDIT_CAP) {
      throw new DailyCreditCapExceededError(SCALE_DAILY_CREDIT_CAP, spentToday);
    }
    return;
  }
  if (account.balance < cost) {
    throw new InsufficientCreditsError(cost, account.balance);
  }
}

/** Atomically decrements the balance and logs a ledger row. Call this only
 * after a generation has been persisted as completed -- a failed generation
 * is never charged. The WHERE balance >= cost guard makes this safe even if
 * a race slipped past checkAndReserveCredits.
 *
 * Unlimited plans (Scale) skip the balance-decrementing UPDATE and its guard
 * entirely -- without this, a heavy Scale user's stored balance would
 * eventually dip below `cost` and get wrongly blocked despite the plan being
 * unlimited. The ledger row is still written so AI Usage history and any
 * future admin/ops analytics stay accurate. */
export async function deductCredits(params: {
  userId: string;
  cost: number;
  /** Omit for charges not tied to a stored generation (e.g. agent steps). */
  generationId?: string;
  reason?: string;
}): Promise<void> {
  const account = await getOrInitCreditAccount(params.userId);
  if (PLANS[account.planId as PlanId]?.unlimited) {
    await db.insert(creditLedger).values({
      id: crypto.randomUUID(),
      userId: params.userId,
      delta: -params.cost,
      reason: params.reason ?? "ai_generation",
      generationId: params.generationId ?? null,
      balanceAfter: account.balance,
    });
    return;
  }

  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(userCredits)
      .set({ balance: sql`${userCredits.balance} - ${params.cost}`, updatedAt: new Date() })
      .where(and(eq(userCredits.userId, params.userId), gte(userCredits.balance, params.cost)))
      .returning();
    if (!updated) {
      throw new InsufficientCreditsError(params.cost, 0);
    }
    await tx.insert(creditLedger).values({
      id: crypto.randomUUID(),
      userId: params.userId,
      delta: -params.cost,
      reason: params.reason ?? "ai_generation",
      generationId: params.generationId ?? null,
      balanceAfter: updated.balance,
    });
  });
}

/** Gives back credits for a charge whose work failed (e.g. an agent planner call
 * that errored or timed out). Writes a positive ledger row; unlimited plans have
 * no stored balance to restore, so only the ledger row is written. */
export async function refundCredits(params: { userId: string; cost: number; reason: string }): Promise<void> {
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
  if (Number(row?.micros ?? 0) >= DAILY_IMAGE_BUDGET_MICROS) {
    throw new DailyImageCapacityError();
  }
}
