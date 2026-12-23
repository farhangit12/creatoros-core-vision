import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { creditLedger, userCredits } from "@/db/schema";
import { PLANS } from "@/lib/credits";
import { polarClient, POLAR_PRODUCT_TO_PLAN } from "@/lib/server/polar-client";
import { recordAuditEvent } from "@/lib/server/audit-log";

type AuditEntry = { event: string; metadata: Record<string, unknown> };

/**
 * The only place that writes subscription state into our database. Called by the webhook (auth.ts),
 * the checkout-return page, and credits.ts when a paid period has run out.
 *
 * Webhooks can arrive twice, late or out of order, so their content is never used: this asks Polar
 * for the current state (by our own user id) and applies that. One user is synced at a time, with
 * the question asked inside the lock, so an older answer can't overwrite a newer one.
 */
export async function syncPolarSubscriptionState(userId: string): Promise<void> {
  const [known] = await db
    .select({ userId: userCredits.userId })
    .from(userCredits)
    .where(eq(userCredits.userId, userId));
  // Deleted user, or signup still running: nothing to sync.
  if (!known) return;

  const audit = await db.transaction(async (tx): Promise<AuditEntry | null> => {
    // Not the account row's own lock: that would make AI requests wait for Polar.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`polar:${userId}`}))`);
    const state = await polarClient.customers.getStateExternal({ externalId: userId });
    // past_due means Polar is still retrying a failed charge; the plan only ends when it gives up.
    const subscription = state.activeSubscriptions.find(
      (s) => s.status === "active" || s.status === "trialing" || s.status === "past_due",
    );
    const [account] = await tx
      .select()
      .from(userCredits)
      .where(eq(userCredits.userId, userId))
      .for("update");
    if (!account) return null;

    const save = (values: Partial<typeof userCredits.$inferInsert>) =>
      tx
        .update(userCredits)
        .set({ polarCustomerId: state.id, updatedAt: new Date(), ...values })
        .where(eq(userCredits.userId, userId));
    const log = (reason: string, delta: number, balanceAfter: number) =>
      tx
        .insert(creditLedger)
        .values({ id: crypto.randomUUID(), userId, delta, reason, balanceAfter });

    if (!subscription) {
      // Back to Free. Credits already granted stay.
      await save({ planId: "free", polarSubscriptionId: null, subscriptionStatus: null });
      if (account.planId === "free") return null;
      await log("plan_downgraded", 0, account.balance);
      return { event: "plan_downgraded", metadata: { from: account.planId } };
    }

    const planId = POLAR_PRODUCT_TO_PLAN[subscription.productId];
    // A product we don't know (old or test): don't guess a plan.
    if (!planId) return null;
    const plan = PLANS[planId];
    const current = {
      planId,
      polarSubscriptionId: subscription.id,
      subscriptionStatus: subscription.cancelAtPeriodEnd ? "canceled" : subscription.status,
    };

    // A later period end than the stored one means a new payment, so the plan's credits are granted.
    if (subscription.currentPeriodEnd.getTime() > account.renewsAt.getTime()) {
      const balance = plan.unlimited ? account.balance : plan.monthlyCredits;
      await save({ ...current, balance, renewsAt: subscription.currentPeriodEnd });
      await log("subscription_granted", balance - account.balance, balance);
      return { event: "plan_granted", metadata: { planId } };
    }

    // Same period: a plan switch or a status change. No new credits.
    await save(current);
    if (account.planId === planId) return null;
    await log("plan_changed", 0, account.balance);
    return { event: "plan_changed", metadata: { from: account.planId, to: planId } };
  });

  if (audit) await recordAuditEvent({ userId, ...audit });
}
