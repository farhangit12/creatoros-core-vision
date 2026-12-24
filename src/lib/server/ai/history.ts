import type { AiFeature } from "@/lib/ai/operations";
import { deleteGenerations } from "@/lib/server/ai/generation-records";
import { createServerFn } from "@tanstack/react-start";
import { UserError } from "@/lib/errors";
import { requireUserId } from "@/lib/server/require-user";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { CREATIONS_PAGE } from "@/lib/server/list-limit";
import { offsetSchema } from "@/lib/server/page-input";
import { db } from "@/db";
import { aiFeatureValues, aiGenerations, aiAssets } from "@/db/schema";
import { destroyImageFromCloudinary } from "@/lib/server/files-storage";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

function toSerializableGeneration(row: typeof aiGenerations.$inferSelect) {
  return { ...row, input: row.input as Json, output: row.output as Json };
}

// Written out, because a type made from the schema would keep the schema in the browser's files.
type ListStudioCreations = {
  feature: AiFeature;
  operations: string[];
  limit?: number;
  offset?: number;
};
const listStudioCreationsSchema = z
  .object({
    feature: z.enum(aiFeatureValues),
    operations: z.array(z.string().min(1)).min(1),
    limit: z.number().int().min(1).max(CREATIONS_PAGE).default(CREATIONS_PAGE),
    offset: offsetSchema,
  })
  .strict();

export const listStudioCreations = createServerFn({ method: "GET" })
  .validator((input: ListStudioCreations) => listStudioCreationsSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();

    const rows = await db
      .select()
      .from(aiGenerations)
      .where(
        and(
          eq(aiGenerations.userId, userId),
          eq(aiGenerations.feature, data.feature),
          inArray(aiGenerations.operation, data.operations),
        ),
      )
      .orderBy(desc(aiGenerations.createdAt), aiGenerations.id)
      .limit(data.limit)
      .offset(data.offset);

    if (rows.length === 0) {
      return [];
    }

    const assetRows = await db
      .select()
      .from(aiAssets)
      .where(
        and(
          eq(aiAssets.userId, userId),
          inArray(
            aiAssets.generationId,
            rows.map((r) => r.id),
          ),
        ),
      )
      .orderBy(aiAssets.variantIndex);

    const assetsByGeneration = new Map<string, (typeof aiAssets.$inferSelect)[]>();
    for (const asset of assetRows) {
      const list = assetsByGeneration.get(asset.generationId) ?? [];
      list.push(asset);
      assetsByGeneration.set(asset.generationId, list);
    }

    return rows.map((row) => ({
      ...toSerializableGeneration(row),
      assets: (assetsByGeneration.get(row.id) ?? []).map((a) => ({
        ...a,
        metadata: a.metadata as Json,
      })),
    }));
  });

const clearStudioCreationsSchema = z
  .object({
    feature: z.enum(aiFeatureValues),
    operations: z.array(z.string().min(1)).min(1),
  })
  .strict();

export const clearStudioCreations = createServerFn({ method: "POST" })
  .validator((input: unknown) => clearStudioCreationsSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();

    const rows = await db
      .select({ id: aiGenerations.id })
      .from(aiGenerations)
      .where(
        and(
          eq(aiGenerations.userId, userId),
          eq(aiGenerations.feature, data.feature),
          inArray(aiGenerations.operation, data.operations),
        ),
      );
    if (rows.length === 0) {
      return { deleted: 0 };
    }
    const ids = rows.map((r) => r.id);

    const assetRows = await db
      .select({ url: aiAssets.url })
      .from(aiAssets)
      .where(and(eq(aiAssets.userId, userId), inArray(aiAssets.generationId, ids)));
    await Promise.all(assetRows.map((a) => destroyImageFromCloudinary(a.url)));

    // aiAssets rows cascade-delete with their parent generation (FK
    // onDelete: "cascade") -- no separate delete needed for them.
    await deleteGenerations(
      userId,
      and(
        eq(aiGenerations.feature, data.feature),
        inArray(aiGenerations.operation, data.operations),
      ),
    );

    return { deleted: ids.length };
  });

const getGenerationSchema = z
  .object({
    generationId: z.string().min(1),
  })
  .strict();

export const getGeneration = createServerFn({ method: "GET" })
  .validator((input: unknown) => getGenerationSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();

    const [row] = await db
      .select()
      .from(aiGenerations)
      .where(and(eq(aiGenerations.id, data.generationId), eq(aiGenerations.userId, userId)));
    if (!row) {
      throw new UserError("Creation not found.");
    }

    const assetRows = await db
      .select()
      .from(aiAssets)
      .where(and(eq(aiAssets.generationId, data.generationId), eq(aiAssets.userId, userId)))
      .orderBy(aiAssets.variantIndex);

    return {
      ...toSerializableGeneration(row),
      assets: assetRows.map((a) => ({ ...a, metadata: a.metadata as Json })),
    };
  });
