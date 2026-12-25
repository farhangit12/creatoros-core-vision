import { handleOAuthUserInfo } from "better-auth/oauth2";
import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env["BETTER_AUTH_SECRET"] = "a-test-secret-that-is-long-enough-0123456789";
  process.env["BETTER_AUTH_URL"] = "http://localhost:3000";
});
vi.mock("@/lib/server/email", () => ({
  sendEmailVerification: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  sendLimitWarningEmail: vi.fn(),
}));

import { db } from "@/db";
import * as s from "@/db/schema";
import { auth } from "@/lib/auth";

/** What better-auth does when Google sends someone back to us. */
async function googleSignIn(email: string, emailVerified = true) {
  const context = await auth.$context;
  return handleOAuthUserInfo({ context } as unknown as Parameters<typeof handleOAuthUserInfo>[0], {
    userInfo: { id: `google-${email}`, email, name: "Real owner", emailVerified },
    account: { providerId: "google", accountId: `google-${email}` },
  });
}

async function passwordAccount(confirmed: boolean) {
  const id = crypto.randomUUID();
  const email = `${id}@example.test`;
  await db.insert(s.user).values({
    id,
    email,
    name: "Signed up first",
    emailVerified: confirmed,
    twoFactorEnabled: true,
    updatedAt: new Date(),
  });
  await db.insert(s.account).values({
    id: crypto.randomUUID(),
    userId: id,
    providerId: "credential",
    accountId: id,
    password: "hash",
    updatedAt: new Date(),
  });
  await db.insert(s.session).values({
    id: crypto.randomUUID(),
    userId: id,
    token: crypto.randomUUID(),
    expiresAt: new Date(Date.now() + 60_000),
    updatedAt: new Date(),
  });
  return { id, email };
}

const waysIn = async (userId: string) =>
  (await db.select().from(s.account).where(eq(s.account.userId, userId)))
    .map((a) => a.providerId)
    .sort();
const sessions = (userId: string) =>
  db.select().from(s.session).where(eq(s.session.userId, userId));
const person = async (userId: string) =>
  (await db.select().from(s.user).where(eq(s.user.id, userId)))[0]!;

it("Google opens a never-confirmed account, and whoever set its password is locked out", async () => {
  const { id, email } = await passwordAccount(false);
  const result = await googleSignIn(email);
  expect(result.error).toBeNull();
  expect(await waysIn(id)).toEqual(["google"]);
  expect((await sessions(id)).map((row) => row.id)).toEqual([result.data?.session.id]);
  expect(await person(id)).toMatchObject({ emailVerified: true, twoFactorEnabled: false });
});

it("a confirmed account keeps its password and second step", async () => {
  const { id, email } = await passwordAccount(true);
  await googleSignIn(email);
  expect(await waysIn(id)).toEqual(["credential", "google"]);
  expect((await person(id)).twoFactorEnabled).toBe(true);
});

it("an address Google has not confirmed opens nothing", async () => {
  const { id, email } = await passwordAccount(false);
  expect((await googleSignIn(email, false)).error).toBe("account not linked");
  expect(await waysIn(id)).toEqual(["credential"]);
});
