import { deleteGenerations } from "@/lib/server/ai/generation-records";
import { createServerFn } from "@tanstack/react-start";
import { UserError } from "@/lib/errors";
import { requireUserId } from "@/lib/server/require-user";
import { and, count, desc, eq, sum } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { aiFeatureValues, aiGenerationStatusValues, aiGenerations, aiAssets } from "@/db/schema";
import { deleteStoredFiles } from "@/lib/server/files-storage";

const listGenerationsSchema = z
  .object({
    feature: z.enum(aiFeatureValues).optional(),
    status: z.enum(aiGenerationStatusValues).optional(),
    limit: z.number().int().min(1).max(200).optional(),
  })
  .strict();

export const listGenerations = createServerFn({ method: "GET" })
  .validator((input: unknown) => listGenerationsSchema.parse(input ?? {}))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const conditions = [eq(aiGenerations.userId, userId)];
    if (data.feature) conditions.push(eq(aiGenerations.feature, data.feature));
    if (data.status) conditions.push(eq(aiGenerations.status, data.status));

    // Without what was asked and made: that is large, and this list doesn't show it.
    return db
      .select({
        id: aiGenerations.id,
        feature: aiGenerations.feature,
        status: aiGenerations.status,
        model: aiGenerations.model,
        totalTokens: aiGenerations.totalTokens,
        costMicros: aiGenerations.costMicros,
        createdAt: aiGenerations.createdAt,
      })
      .from(aiGenerations)
      .where(and(...conditions))
      .orderBy(desc(aiGenerations.createdAt))
      .limit(data.limit ?? 50);
  });

const deleteGenerationSchema = z
  .object({
    generationId: z.string().min(1),
  })
  .strict();

export const deleteGeneration = createServerFn({ method: "POST" })
  .validator((input: unknown) => deleteGenerationSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();

    const [generation] = await db
      .select({ id: aiGenerations.id })
      .from(aiGenerations)
      .where(and(eq(aiGenerations.id, data.generationId), eq(aiGenerations.userId, userId)));
    if (!generation) {
      throw new UserError("Generation not found.");
    }

    const assets = await db
      .select({ url: aiAssets.url })
      .from(aiAssets)
      .where(and(eq(aiAssets.generationId, data.generationId), eq(aiAssets.userId, userId)));
    await deleteStoredFiles(assets.map((a) => a.url));

    // aiAssets rows cascade-delete with their parent generation (FK
    // onDelete: "cascade") -- no separate delete needed for them.
    await deleteGenerations(userId, eq(aiGenerations.id, data.generationId));

    return { success: true };
  });

export const getUsageSummary = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();

  const [totals, byFeature, byStatus] = await Promise.all([
    db
      .select({
        totalGenerations: count(),
        totalTokens: sum(aiGenerations.totalTokens),
        totalCostCents: sum(aiGenerations.costCents),
        totalCostMicros: sum(aiGenerations.costMicros),
      })
      .from(aiGenerations)
      .where(eq(aiGenerations.userId, userId)),
    db
      .select({ feature: aiGenerations.feature, count: count() })
      .from(aiGenerations)
      .where(eq(aiGenerations.userId, userId))
      .groupBy(aiGenerations.feature),
    db
      .select({ status: aiGenerations.status, count: count() })
      .from(aiGenerations)
      .where(eq(aiGenerations.userId, userId))
      .groupBy(aiGenerations.status),
  ]);

  return {
    totalGenerations: totals[0]?.totalGenerations ?? 0,
    totalTokens: Number(totals[0]?.totalTokens ?? 0),
    totalCostCents: Number(totals[0]?.totalCostCents ?? 0),
    totalCostMicros: Number(totals[0]?.totalCostMicros ?? 0),
    byFeature,
    byStatus,
  };
});
