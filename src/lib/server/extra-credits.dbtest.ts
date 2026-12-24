import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ userId: "", orders: [] as unknown[], list: vi.fn() }));
vi.mock("@/lib/server/require-user", () => ({ requireUserId: async () => h.userId }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({ handler: (fn: () => unknown) => fn }),
}));
vi.mock("@/lib/server/email", () => ({ sendLimitWarningEmail: vi.fn() }));
vi.mock("@/lib/server/polar-client", () => ({
  polarClient: { orders: { list: h.list } },
  POLAR_PRODUCT_TO_PLAN: {},
  EXTRA_CREDITS_PRODUCT_ID: "prod-extra",
}));

import { db } from "@/db";
import * as s from "@/db/schema";
import { getCreditBalance, holdCredits, settleCredits } from "./credits";
import { syncExtraCredits } from "./extra-credits";

const exactly = (credits: number) => ({ typical: credits, max: credits });
const setAccount = (values: Partial<typeof s.userCredits.$inferInsert>) =>
  db.update(s.userCredits).set(values).where(eq(s.userCredits.userId, h.userId));
const ledger = () => db.select().from(s.creditLedger).where(eq(s.creditLedger.userId, h.userId));

beforeEach(async () => {
  h.userId = `extra-${crypto.randomUUID()}`;
  h.list.mockReset().mockImplementation(async () => ({ result: { items: h.orders } }));
  h.orders = [{ id: `o-${h.userId}`, status: "paid" }];
  await db
    .insert(s.user)
    .values({ id: h.userId, name: "T", email: `${h.userId}@example.test`, updatedAt: new Date() });
  await db.insert(s.userCredits).values({
    userId: h.userId,
    planId: "pro",
    balance: 2000,
    renewsAt: new Date(Date.now() + 86_400_000),
  });
});
afterEach(async () => {
  await db.delete(s.user).where(eq(s.user.id, h.userId));
});

it("adds a paid pack once, however often Polar tells us, and only asks for this user's packs", async () => {
  await Promise.all([1, 2, 3].map(() => syncExtraCredits(h.userId)));
  await syncExtraCredits(h.userId);
  expect(h.list).toHaveBeenCalledWith(
    expect.objectContaining({ externalCustomerId: h.userId, productId: "prod-extra" }),
  );
  expect(await getCreditBalance()).toMatchObject({ balance: 2000, extraCredits: 1000 });
  await syncExtraCredits("no-such-user");
});

it("ignores unpaid orders and takes back a refunded pack once", async () => {
  h.orders = [{ id: `p-${h.userId}`, status: "pending" }];
  await syncExtraCredits(h.userId);
  expect((await getCreditBalance()).extraCredits).toBe(0);
  h.orders = [{ id: `o-${h.userId}`, status: "paid" }];
  await syncExtraCredits(h.userId);
  h.orders = [{ id: `o-${h.userId}`, status: "refunded" }];
  await syncExtraCredits(h.userId);
  await syncExtraCredits(h.userId);
  expect((await getCreditBalance()).extraCredits).toBe(0);
});

it("uses the plan first, then the pack past the daily share, and gives back the pack first", async () => {
  await syncExtraCredits(h.userId);
  await settleCredits(await holdCredits(h.userId, exactly(195), "ai_generation"), 195);
  // 5 left today, so these 20 are 5 from the plan and 15 from the pack.
  const hold = await holdCredits(h.userId, { typical: 2, max: 20 }, "ai_generation");
  expect(hold).toMatchObject({ held: 20, extra: 15 });
  expect(await settleCredits(hold, 8)).toBe(8);
  expect(await settleCredits(hold, 0)).toBe(0); // a second end changes nothing
  expect(await getCreditBalance()).toMatchObject({
    balance: 1800,
    spentToday: 200,
    extraCredits: 997,
    available: 997,
  });
});

it("lets Scale go past fair use with a pack, and keeps packs after a renewal", async () => {
  await setAccount({ planId: "scale", balance: 0 });
  await syncExtraCredits(h.userId);
  await settleCredits(await holdCredits(h.userId, exactly(1000), "ai_generation"), 1000);
  await settleCredits(await holdCredits(h.userId, exactly(100), "ai_generation"), 100);
  await setAccount({ planId: "pro", renewsAt: new Date(Date.now() - 1000) });
  expect(await getCreditBalance()).toMatchObject({ balance: 2000, extraCredits: 900 });
});

it("never lets parallel requests spend a pack twice", async () => {
  await setAccount({ planId: "free", balance: 0 });
  await syncExtraCredits(h.userId);
  const results = await Promise.allSettled(
    [1, 2, 3, 4].map(() => holdCredits(h.userId, exactly(400), "image_generation")),
  );
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
  expect((await getCreditBalance()).extraCredits).toBe(200);
});

it("gives credits back when the server stopped mid-work, but not while work may still run", async () => {
  await syncExtraCredits(h.userId);
  await holdCredits(h.userId, exactly(230), "ai_generation"); // 200 plan + 30 pack, never settled
  expect(await getCreditBalance()).toMatchObject({ balance: 1800, extraCredits: 970 });
  await db
    .update(s.creditLedger)
    .set({ createdAt: new Date(Date.now() - 16 * 60_000) })
    .where(eq(s.creditLedger.userId, h.userId));
  await Promise.all([getCreditBalance(), getCreditBalance()]);
  expect(await getCreditBalance()).toMatchObject({
    balance: 2000,
    extraCredits: 1000,
    spentToday: 0,
  });
  expect((await ledger()).filter((row) => row.reason.endsWith("_hold"))).toHaveLength(0);
});

it("does not refund finished work later", async () => {
  await settleCredits(await holdCredits(h.userId, exactly(10), "knowledge_index"), 10);
  await db
    .update(s.creditLedger)
    .set({ createdAt: new Date(Date.now() - 16 * 60_000) })
    .where(eq(s.creditLedger.userId, h.userId));
  expect((await getCreditBalance()).balance).toBe(1990);
});
