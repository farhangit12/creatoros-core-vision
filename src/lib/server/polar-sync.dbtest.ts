import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ getStateExternal: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: {} }));
vi.mock("@/lib/server/polar-client", () => ({
  polarClient: { customers: { getStateExternal: h.getStateExternal } },
  POLAR_PRODUCT_TO_PLAN: { "prod-pro": "pro", "prod-scale": "scale" },
}));

import { db } from "@/db";
import * as s from "@/db/schema";
import { getOrInitCreditAccount } from "./credits";
import { syncPolarSubscriptionState } from "./polar-sync";

const DAY = 86_400_000;
const periodEnd = new Date(Date.now() + 30 * DAY);
let userId = "";

const subscribed = (productId: string, end = periodEnd) => ({
  id: "cus",
  activeSubscriptions: [
    { id: "sub", productId, status: "active", cancelAtPeriodEnd: false, currentPeriodEnd: end },
  ],
});
const unsubscribed = { id: "cus", activeSubscriptions: [] };

const account = async () =>
  (await db.select().from(s.userCredits).where(eq(s.userCredits.userId, userId)))[0];
const ledger = (reason: string) =>
  db
    .select()
    .from(s.creditLedger)
    .where(eq(s.creditLedger.userId, userId))
    .then((rows) => rows.filter((row) => row.reason === reason));

beforeEach(async () => {
  h.getStateExternal.mockReset();
  userId = crypto.randomUUID();
  await db
    .insert(s.user)
    .values({ id: userId, name: "T", email: `${userId}@example.test`, updatedAt: new Date() });
  await db
    .insert(s.userCredits)
    .values({ userId, balance: 150, renewsAt: new Date(Date.now() + 10 * DAY) });
});

describe("syncPolarSubscriptionState", () => {
  it("grants credits once when the same webhook arrives several times at once", async () => {
    h.getStateExternal.mockResolvedValue(subscribed("prod-pro"));
    await Promise.all([1, 2, 3].map(() => syncPolarSubscriptionState(userId)));
    await syncPolarSubscriptionState(userId); // a later replay
    expect(await account()).toMatchObject({ planId: "pro", balance: 2000 });
    expect(await ledger("subscription_granted")).toHaveLength(1);
  });

  it("a replay does not refill credits that were spent", async () => {
    h.getStateExternal.mockResolvedValue(subscribed("prod-pro"));
    await syncPolarSubscriptionState(userId);
    await db.update(s.userCredits).set({ balance: 5 }).where(eq(s.userCredits.userId, userId));
    await syncPolarSubscriptionState(userId);
    expect((await account())?.balance).toBe(5);
  });

  it("a slow webhook can't put back an older state", async () => {
    // Polar answers the first call slowly with the plan as it was; meanwhile the plan is cancelled.
    let live: unknown = subscribed("prod-pro");
    h.getStateExternal.mockImplementationOnce(async () => {
      const seen = live;
      await new Promise((resolve) => setTimeout(resolve, 200));
      return seen;
    });
    h.getStateExternal.mockImplementation(async () => live);
    const slow = syncPolarSubscriptionState(userId);
    await new Promise((resolve) => setTimeout(resolve, 50));
    live = unsubscribed;
    await Promise.all([slow, syncPolarSubscriptionState(userId)]);
    expect((await account())?.planId).toBe("free");
  });

  it("applies a plan switch in the middle of a period, without a new grant", async () => {
    h.getStateExternal.mockResolvedValue(subscribed("prod-pro"));
    await syncPolarSubscriptionState(userId);
    h.getStateExternal.mockResolvedValue(subscribed("prod-scale"));
    await syncPolarSubscriptionState(userId);
    expect((await account())?.planId).toBe("scale");
    expect(await ledger("subscription_granted")).toHaveLength(1);
    expect(await ledger("plan_changed")).toHaveLength(1);
  });

  it("leaves the balance alone on unlimited Scale, and fills it when switching to a limited plan", async () => {
    h.getStateExternal.mockResolvedValue(subscribed("prod-scale"));
    await syncPolarSubscriptionState(userId);
    expect(await account()).toMatchObject({ planId: "scale", balance: 150 });
    h.getStateExternal.mockResolvedValue(subscribed("prod-pro"));
    await syncPolarSubscriptionState(userId);
    await syncPolarSubscriptionState(userId);
    expect(await account()).toMatchObject({ planId: "pro", balance: 2000 });
    h.getStateExternal.mockResolvedValue(unsubscribed);
    await syncPolarSubscriptionState(userId);
    expect(await account()).toMatchObject({ planId: "free", balance: 2000 });
  });

  it("ignores a deleted user without calling Polar, so the webhook isn't retried forever", async () => {
    await syncPolarSubscriptionState("no-such-user");
    expect(h.getStateExternal).not.toHaveBeenCalled();
  });
});

describe("a missed cancellation webhook", () => {
  const expired = (updatedAt: Date) =>
    db
      .update(s.userCredits)
      .set({
        planId: "scale",
        polarSubscriptionId: "sub",
        renewsAt: new Date(Date.now() - DAY),
        updatedAt,
      })
      .where(eq(s.userCredits.userId, userId));

  it("is caught by asking Polar once the paid period is over", async () => {
    await expired(new Date(Date.now() - DAY));
    h.getStateExternal.mockResolvedValue(unsubscribed);
    expect((await getOrInitCreditAccount(userId)).planId).toBe("free");
  });

  it("keeps the account usable when Polar is down, and asks at most once an hour", async () => {
    await expired(new Date(Date.now() - DAY));
    h.getStateExternal.mockRejectedValue(new Error("polar down"));
    await Promise.all([1, 2, 3].map(() => getOrInitCreditAccount(userId)));
    expect((await getOrInitCreditAccount(userId)).planId).toBe("scale");
    expect(h.getStateExternal).toHaveBeenCalledTimes(1);
  });
});
