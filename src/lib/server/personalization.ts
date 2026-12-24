import { createServerFn } from "@tanstack/react-start";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { userPersonalization } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { NO_PERSONALIZATION, PERSONAL_LIMITS, type Personalization } from "@/lib/personalization";
import { logger } from "@/lib/server/logger";
import { requireUserId } from "@/lib/server/require-user";

// Requires drizzle/0012_personalization.sql. Every query filters by userId.
const text = (max: number) => z.string().trim().max(max);
const schema = z
  .object({
    enabled: z.boolean(),
    callMe: text(PERSONAL_LIMITS.callMe),
    work: text(PERSONAL_LIMITS.work),
    audience: text(PERSONAL_LIMITS.audience),
    instructions: text(PERSONAL_LIMITS.instructions),
  })
  .strict();

const MISSING_TABLE = "42P01";

/** True when the migration was not run on the database this site uses. */
export function isMissingTable(error: unknown): boolean {
  const { cause = error } = error as { cause?: unknown };
  return (cause as { code?: string } | null)?.code === MISSING_TABLE;
}

function explain(error: unknown): never {
  if (isMissingTable(error)) {
    logger.error(
      "user_personalization is missing: run drizzle/0012_personalization.sql",
      {},
      error,
    );
    throw new UserError(
      "Personalisation isn't set up on this site's database yet. Everything else keeps working.",
    );
  }
  throw error;
}

export async function loadPersonalization(userId: string): Promise<Personalization> {
  const t = userPersonalization;
  const [row] = await db
    .select({
      enabled: t.enabled,
      callMe: t.callMe,
      work: t.work,
      audience: t.audience,
      instructions: t.instructions,
    })
    .from(t)
    .where(eq(t.userId, userId))
    .limit(1)
    .catch(explain);
  return row ?? NO_PERSONALIZATION;
}

export const getPersonalization = createServerFn({ method: "GET" }).handler(async () =>
  loadPersonalization(await requireUserId()),
);

export const updatePersonalization = createServerFn({ method: "POST" })
  .validator((input: unknown) => schema.parse(input))
  .handler(async ({ data }): Promise<Personalization> => {
    const userId = await requireUserId();
    const values = { ...data, updatedAt: new Date() };
    await db
      .insert(userPersonalization)
      .values({ userId, ...values })
      .onConflictDoUpdate({ target: userPersonalization.userId, set: values })
      .catch(explain);
    return data;
  });
