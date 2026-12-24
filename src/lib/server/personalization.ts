import { createServerFn } from "@tanstack/react-start";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { userPersonalization } from "@/db/schema";
import { NO_PERSONALIZATION, PERSONAL_LIMITS, type Personalization } from "@/lib/personalization";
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
    .limit(1);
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
      .onConflictDoUpdate({ target: userPersonalization.userId, set: values });
    return data;
  });
