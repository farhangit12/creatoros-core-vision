import { deleteGenerations } from "@/lib/server/ai/generation-records";
import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { captcha, twoFactor } from "better-auth/plugins";
import { checkout, polar, portal, webhooks } from "@polar-sh/better-auth";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { sendEmailVerification, sendPasswordResetEmail } from "@/lib/server/email";
import { deleteAllUploads, deleteStoredFiles } from "@/lib/server/files-storage";
import { initCreditAccountForNewUser } from "@/lib/server/credits";
import { CHECKOUT_ENABLED } from "@/lib/credits";
import { EMAIL_DELIVERY_ENABLED } from "@/lib/email-delivery";
import { EXTRA_CREDITS_PRODUCT_ID, polarClient } from "@/lib/server/polar-client";
import { syncExtraCredits } from "@/lib/server/extra-credits";
import { syncPolarSubscriptionState } from "@/lib/server/polar-sync";
import { deleteOldAuditEvents, recordAuditEvent } from "@/lib/server/audit-log";
import { TURNSTILE_SITE_KEY } from "@/lib/captcha";
import { logger } from "@/lib/server/logger";
import { runInBackground } from "@/lib/server/execution-context";
import { checkStorageLimits } from "@/lib/server/free-limits";

/** Removes everything this person has in our file storage. */
async function deleteStoredData(userId: string): Promise<void> {
  const pictures = await db
    .select({ url: schema.aiAssets.url })
    .from(schema.aiAssets)
    .where(eq(schema.aiAssets.userId, userId));
  await Promise.all([deleteStoredFiles(pictures.map((p) => p.url)), deleteAllUploads(userId)]);
}

/** Someone may have signed up with an address that isn't theirs and never confirmed it. When the real owner
 * arrives through Google, everything that person could sign in with goes before Google is connected. */
export async function dropUnconfirmedSignIn(userId: string): Promise<void> {
  const [found] = await db
    .select({ confirmed: schema.user.emailVerified })
    .from(schema.user)
    .where(eq(schema.user.id, userId));
  if (!found || found.confirmed) return;
  await db.transaction(async (tx) => {
    await tx.delete(schema.session).where(eq(schema.session.userId, userId));
    await tx.delete(schema.account).where(eq(schema.account.userId, userId));
    await tx.delete(schema.twoFactor).where(eq(schema.twoFactor.userId, userId));
    await tx.update(schema.user).set({ twoFactorEnabled: false }).where(eq(schema.user.id, userId));
  });
}

/** Bounds a best-effort Polar SDK call so it can never hang the request it's
 * attached to -- these hooks are explicitly meant to be "never blocking",
 * but a bare `await` on a third-party API call has no such guarantee on its
 * own. Short timeout: these are fire-and-forget sync operations, not
 * something a real user is ever waiting on directly. */
async function withPolarTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after 8000ms`)), 8_000),
    ),
  ]);
}

const isUnknownToPolar = (error: unknown) =>
  (error as { statusCode?: unknown } | null)?.statusCode === 404;

/** Keeps the name and email at our payment provider current. Polar only knows people who opened checkout:
 * it creates the customer there, from the account id we pass. */
async function updatePolarCustomerBestEffort(user: {
  id: string;
  email: string;
  name: string;
}): Promise<void> {
  try {
    await withPolarTimeout(
      polarClient.customers.updateExternal({
        externalId: user.id,
        customerUpdateExternalID: { email: user.email, name: user.name },
      }),
      "Polar customer update",
    );
  } catch (error) {
    if (isUnknownToPolar(error)) return;
    logger.error("Polar customer update failed (non-blocking)", undefined, error);
  }
}

/** Accounts made before December 2026 were all sent to Polar, so this also runs while checkout is off. */
async function deletePolarCustomerBestEffort(userId: string): Promise<void> {
  try {
    await withPolarTimeout(
      polarClient.customers.deleteExternal({ externalId: userId }),
      "Polar customer delete",
    );
  } catch (error) {
    if (isUnknownToPolar(error)) return;
    logger.error("Polar customer delete failed (non-blocking)", undefined, error);
  }
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    // Nobody gets in with an address they can't read mail for. Google confirms addresses itself.
    requireEmailVerification: true,
    // The confirmation email would never arrive, so nobody could finish signing up. Existing accounts still sign in.
    disableSignUp: !EMAIL_DELIVERY_ENABLED,
    sendResetPassword: async ({ user, url }) => {
      await sendPasswordResetEmail({ to: user.email, name: user.name, url });
    },
  },
  // Used by both the signup-verification flow (requireEmailVerification
  // above) and the change-email flow -- confirms control of an email address
  // before it's trusted. `sendOnSignIn` re-sends the link if someone tries
  // to sign in before verifying, instead of just leaving them stuck.
  // `autoSignInAfterVerification` logs them straight in when they click the
  // link, instead of requiring a second manual sign-in right after.
  emailVerification: {
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmailVerification({ to: user.email, name: user.name, url });
    },
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
  },
  user: {
    changeEmail: {
      enabled: true,
    },
    deleteUser: {
      enabled: true,
      beforeDelete: async (user) => {
        await recordAuditEvent({ userId: user.id, event: "account_deleted" });
        await deleteStoredData(user.id);
        await deleteGenerations(user.id, undefined);
        await deletePolarCustomerBestEffort(user.id);
      },
    },
  },
  socialProviders: {
    google: {
      clientId: process.env["GOOGLE_CLIENT_ID"] as string,
      clientSecret: process.env["GOOGLE_CLIENT_SECRET"] as string,
    },
  },
  // Google confirms the address, so it may open an account whose own confirmation email was never used. The
  // account hook below first removes the password someone else may have set on it.
  account: { accountLinking: { requireLocalEmailVerified: false } },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          // Covers both email/password and Google OAuth signups -- both
          // create a `user` row through this same hook.
          await initCreditAccountForNewUser(user.id);
        },
      },
      update: {
        after: async (user) => {
          if (CHECKOUT_ENABLED) runInBackground(updatePolarCustomerBestEffort(user));
        },
      },
    },
    account: {
      create: {
        before: async (account) => {
          if (account.providerId === "google") await dropUnconfirmedSignIn(account.userId);
        },
      },
    },
    session: {
      create: {
        after: async () => {
          runInBackground(deleteOldAuditEvents());
          runInBackground(checkStorageLimits());
        },
      },
    },
  },
  // Without this, any better-auth-level failure (e.g. the OAuth-callback DB
  // stall documented in server.ts's /api/auth branch) redirects to
  // better-auth's own default `/api/auth/error` -- which, in production,
  // itself immediately redirects again to the bare homepage (`/`) with the
  // error silently sitting in the URL's query string, never shown to the
  // user (confirmed live: `src/routes/index.tsx` never reads it). Pointing
  // this at `/login` instead means the failure lands back where the "sign
  // in with Google" button actually is, and `login.tsx` now reads the
  // `error`/`error_description` params to show a real, visible message
  // instead of a silent dead end.
  onAPIError: {
    errorURL: "/login",
  },
  secret: process.env["BETTER_AUTH_SECRET"],
  baseURL: process.env["BETTER_AUTH_URL"],
  // Explicit instead of relying on the implicit baseURL-only default --
  // hardens origin/CSRF checking for cookie-based auth.
  trustedOrigins: process.env["BETTER_AUTH_URL"] ? [process.env["BETTER_AUTH_URL"]] : undefined,
  // better-auth's default in-memory rate-limit storage doesn't enforce
  // correctly across multiple serverless instances (each has its own
  // memory) -- "database" storage (the `rateLimit` table,
  // drizzle/0008_rate_limit.sql) shares/enforces the limit correctly via
  // Postgres instead. (On Cloudflare Workers this table's own reads had
  // been the dominant trigger of a `cloudflare:sockets`-specific connection
  // stall -- see CLAUDE.md's "Final Handover Push" section -- which was
  // this app's whole reason for moving off Cloudflare; that failure mode is
  // specific to that runtime and doesn't apply on Vercel's plain Node.js
  // functions, so the Postgres-backed storage is used directly here.)
  // `enabled: true` makes rate-limiting explicit rather than relying on
  // better-auth's own `isProduction`-derived default. Built-in special
  // rules already cover /sign-in, /sign-up, /change-password, /change-email
  // (3 req/10s) and password-reset endpoints (3 req/60s) -- see
  // node_modules/better-auth/node_modules/@better-auth/core/.../rate-limiter.
  rateLimit: {
    enabled: true,
    storage: "database",
    // Per IP address. Every new account gets free AI credits, so mass sign-up is what to stop.
    customRules: { "/sign-up/email": { window: 60 * 60, max: 5 } },
  },
  // Without this, better-auth can't determine the real client IP behind
  // Vercel's proxy -- its own default only checks `x-forwarded-for`
  // (node_modules/better-auth/node_modules/@better-auth/core/src/utils/
  // ip.ts), not Vercel's own `x-real-ip` header.
  advanced: {
    ipAddress: {
      ipAddressHeaders: ["x-real-ip", "x-forwarded-for"],
    },
    // Without this, better-auth's internal `runInBackgroundOrAwait` (used
    // by, among other things, the database rate limiter's periodic
    // expired-rows cleanup -- node_modules/better-auth/dist/api/
    // rate-limiter/index.mjs) has no real background-task mechanism to
    // call, so it silently falls through to a plain `await` -- turning a
    // "background" cleanup into something that blocks the actual response.
    // executionContextStorage (execution-context.ts) makes the current
    // request's real Vercel `waitUntil` available here via
    // AsyncLocalStorage, since this handler has no direct access to it.
    // Falls back to a plain `await` (better-auth's own default) wherever no
    // such runtime property exists -- same as before this was wired up.
    backgroundTasks: {
      handler: runInBackground,
    },
  },
  // Best-effort audit trail for the two sensitive self-service account
  // changes that don't go through the databaseHooks below (password/email
  // change). Wrapped so a logging failure can never break the real change
  // it's describing -- recordAuditEvent already swallows its own errors.
  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/change-password" && ctx.path !== "/change-email") return;
      const userId = ctx.context.session?.user?.id ?? ctx.context.newSession?.user?.id;
      if (!userId) return;
      await recordAuditEvent({
        userId,
        event: ctx.path === "/change-password" ? "password_changed" : "email_change_requested",
        ...(ctx.request ? { request: ctx.request } : {}),
      });
    }),
  },
  plugins: [
    // TOTP-based 2FA (authenticator apps -- Google Authenticator, 1Password,
    // etc.). Verified against the real plugin source
    // (node_modules/better-auth/dist/plugins/two-factor/*.mjs) before
    // wiring: `enable` requires the user's current password and returns a
    // TOTP URI + one-time backup codes in a single call; the account isn't
    // actually flagged 2FA-on until the user verifies one real code via
    // `verifyTotp`, closing the "enabled but never confirmed working" gap a
    // naive implementation could leave open. `verifyTotp` is also the same
    // endpoint used to complete a 2FA-gated sign-in (context-dependent on
    // whether a real session or only the pending-2FA cookie is present) --
    // one endpoint, two call sites, confirmed by reading the source rather
    // than assumed.
    twoFactor({
      issuer: "CreatorOS",
    }),
    // Bot check on sign-up, sign-in and password reset (the plugin's default endpoints).
    // Off until both Turnstile keys are set; see docs/OPERATIONS.md.
    ...(TURNSTILE_SITE_KEY && process.env["TURNSTILE_SECRET_KEY"]
      ? [
          captcha({
            provider: "cloudflare-turnstile",
            secretKey: process.env["TURNSTILE_SECRET_KEY"],
          }),
        ]
      : []),
    polar({
      client: polarClient,
      // Turned on, a problem at Polar would stop people from signing up.
      createCustomerOnSignUp: false,
      use: [
        portal(),
        ...(CHECKOUT_ENABLED
          ? [
              checkout({
                products: [
                  { productId: process.env["POLAR_PRO_PRODUCT_ID"] as string, slug: "pro" },
                  { productId: process.env["POLAR_SCALE_PRODUCT_ID"] as string, slug: "scale" },
                  ...(EXTRA_CREDITS_PRODUCT_ID
                    ? [{ productId: EXTRA_CREDITS_PRODUCT_ID, slug: "extra" }]
                    : []),
                ],
                // Signed out, a payment could not be linked to an account.
                authenticatedUsersOnly: true,
                successUrl: "/billing?checkout=success",
              }),
            ]
          : []),
        // Only wired once a webhook is actually registered in Polar's
        // dashboard and POLAR_WEBHOOK_SECRET is set -- webhooks() requires a
        // real secret string, and there's nothing to receive from Polar
        // until an endpoint is registered anyway, so omit rather than risk
        // passing an empty/undefined secret.
        ...(process.env["POLAR_WEBHOOK_SECRET"]
          ? [
              webhooks({
                secret: process.env["POLAR_WEBHOOK_SECRET"],
                onCustomerStateChanged: async (payload) => {
                  if (payload.data.externalId) {
                    await syncPolarSubscriptionState(payload.data.externalId);
                  }
                },
                onOrderPaid: async (payload) => {
                  const externalId = payload.data.customer.externalId;
                  if (externalId) {
                    await syncPolarSubscriptionState(externalId);
                    await syncExtraCredits(externalId);
                  }
                },
                onOrderRefunded: async (payload) => {
                  const externalId = payload.data.customer.externalId;
                  if (externalId) await syncExtraCredits(externalId);
                },
              }),
            ]
          : []),
      ],
    }),
    // Must stay last: cookies set by plugins after it would be dropped.
    tanstackStartCookies(),
  ],
});
