import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { creditLedger, userCredits } from "@/db/schema";
import { EXTRA_CREDITS } from "@/lib/credits";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { EXTRA_CREDITS_PRODUCT_ID, polarClient } from "@/lib/server/polar-client";

/**
 * Bought credits live only in the ledger: what was bought minus what was used. They are separate from the
 * monthly balance, so a renewal or a plan change never wipes them. They are used last.
 */
const EXTRA_REASONS = [
  "extra_purchase",
  "extra_purchase_refund",
  "extra_use_hold",
  "extra_use",
  "extra_use_refund",
];

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Can be below zero when a pack was refunded after its credits were used. */
async function extraTotal(executor: Tx | typeof db, userId: string): Promise<number> {
  const [row] = await executor
    .select({ value: sql<number>`COALESCE(SUM(${creditLedger.delta}), 0)` })
    .from(creditLedger)
    .where(and(eq(creditLedger.userId, userId), inArray(creditLedger.reason, EXTRA_REASONS)));
  return Number(row?.value ?? 0);
}

export async function getExtraCredits(executor: Tx | typeof db, userId: string): Promise<number> {
  return Math.max(0, await extraTotal(executor, userId));
}

/**
 * Adds the packs a user has paid for, and takes back refunded ones. Like the plan sync, it ignores what a
 * webhook says and asks Polar. Each order has one fixed ledger id, so a repeated call adds nothing.
 * shortcut: reads the newest 100 orders and ignores partial refunds; page through them if that shows up.
 */
export async function syncExtraCredits(userId: string): Promise<void> {
  if (!EXTRA_CREDITS_PRODUCT_ID) return;
  const { result } = await polarClient.orders.list({
    externalCustomerId: userId,
    productId: EXTRA_CREDITS_PRODUCT_ID,
    sorting: ["-created_at"],
    limit: 100,
  });
  const entries = result.items.flatMap((order) => {
    const refunded = order.status === "refunded";
    if (!refunded && order.status !== "paid" && order.status !== "partially_refunded") return [];
    const bought = {
      id: `polar-order:${order.id}`,
      delta: EXTRA_CREDITS.credits,
      reason: "extra_purchase",
    };
    if (!refunded) return [bought];
    return [
      bought,
      {
        id: `polar-refund:${order.id}`,
        delta: -EXTRA_CREDITS.credits,
        reason: "extra_purchase_refund",
      },
    ];
  });
  if (entries.length === 0) return;

  const added = await db.transaction(async (tx) => {
    const [account] = await tx
      .select({ userId: userCredits.userId })
      .from(userCredits)
      .where(eq(userCredits.userId, userId))
      .for("update");
    if (!account) return [];
    let total = await extraTotal(tx, userId);
    const done: typeof entries = [];
    for (const entry of entries) {
      const [row] = await tx
        .insert(creditLedger)
        .values({ ...entry, userId, balanceAfter: total + entry.delta })
        .onConflictDoNothing()
        .returning({ id: creditLedger.id });
      if (!row) continue;
      total += entry.delta;
      done.push(entry);
    }
    return done;
  });
  for (const { id, delta, reason } of added) {
    await recordAuditEvent({ userId, event: reason, metadata: { order: id, credits: delta } });
  }
}
