import { inArray } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/server/require-user", () => ({ requireUserId: async () => h.userId }));
vi.mock("@tanstack/react-start", () => {
  const builder = { validator: () => builder, handler: (fn: () => unknown) => fn };
  return { createServerFn: () => builder };
});

import { db } from "@/db";
import * as s from "@/db/schema";
import { exportMyData } from "./data-export";

const [me, other] = [crypto.randomUUID(), crypto.randomUUID()];

beforeEach(async () => {
  h.userId = me;
  const now = new Date();
  for (const id of [me, other]) {
    await db.insert(s.user).values({ id, name: id, email: `${id}@example.com`, updatedAt: now });
    await db.insert(s.session).values({
      id: `s-${id}`,
      token: `token-${id}`,
      userId: id,
      ipAddress: `ip-${id}`,
      userAgent: "Firefox",
      expiresAt: now,
      updatedAt: now,
    });
    await db.insert(s.account).values({
      id: `a-${id}`,
      accountId: `google-${id}`,
      providerId: "google",
      userId: id,
      accessToken: `access-${id}`,
      password: `hash-${id}`,
      updatedAt: now,
    });
    await db
      .insert(s.auditLog)
      .values({ id: `l-${id}`, userId: id, event: "password_changed", ipAddress: `ip-${id}` });
  }
});
afterEach(async () => {
  await db.delete(s.user).where(inArray(s.user.id, [me, other]));
});

it("holds the person's own sign-ins and security log, nobody else's, and nothing to sign in with", async () => {
  const json = (await exportMyData()) as unknown as string;
  const { data } = JSON.parse(json);
  expect(data.signIns).toMatchObject([{ ipAddress: `ip-${me}`, browser: "Firefox" }]);
  expect(data.securityLog).toMatchObject([{ event: "password_changed", ipAddress: `ip-${me}` }]);
  expect(data.signInMethods).toMatchObject([{ provider: "google" }]);
  expect(json).not.toContain(other);
  for (const secret of ["token-", "access-", "hash-"]) expect(json).not.toContain(secret);
});
