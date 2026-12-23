import { createServerFn } from "@tanstack/react-start";
import {
  assertOwnedConversation,
  recordFailedGeneration,
  toDbGeneration,
  toSerializableGeneration,
} from "@/lib/server/ai/generation-records";
import { UserError } from "@/lib/errors";
import { requireUserId } from "@/lib/server/require-user";
import { assertStorageSpace } from "@/lib/server/free-limits";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { aiAssets, aiGenerations } from "@/db/schema";
import { createVariation, generateImages } from "@/lib/ai/image-service";
import {
  createUploadSignature,
  uploadFolder,
  type UploadSignature,
} from "@/lib/server/files-storage";
import {
  checkGlobalImageCapacity,
  getOrInitCreditAccount,
  withCredits,
} from "@/lib/server/credits";
import { imageCost, type PlanId } from "@/lib/credits";
import {
  BatchLimitExceededError,
  FeatureNotAvailableError,
  hasFeature,
  maxImageBatch,
} from "@/lib/plan-features";
import { assertNotDuplicateSubmission } from "@/lib/server/ai/idempotency";
import type { ImageAsset } from "@/lib/ai/types";
import { enforceAiRateLimit } from "@/lib/server/rate-limit";

async function loadOwnedAsset(
  userId: string,
  assetId: string,
): Promise<typeof aiAssets.$inferSelect> {
  const [asset] = await db
    .select()
    .from(aiAssets)
    .where(and(eq(aiAssets.id, assetId), eq(aiAssets.userId, userId)));
  if (!asset) {
    throw new UserError("Source asset not found.");
  }
  return asset;
}

async function persistImageAssets(
  userId: string,
  generationId: string,
  assets: ImageAsset[],
  metadata?: Record<string, unknown>,
): Promise<void> {
  if (assets.length === 0) return;
  await db.insert(aiAssets).values(
    assets.map((asset) => ({
      id: asset.id,
      userId,
      generationId,
      assetType: "image",
      url: asset.url,
      variantIndex: asset.variantIndex,
      width: asset.width,
      height: asset.height,
      metadata: metadata ?? {},
    })),
  );
}

const generateImageSchema = z.object({
  prompt: z.string().trim().min(1, "Prompt is required.").max(2000),
  count: z.number().int().min(1).max(8),
  aspectRatio: z.string().trim().min(1).max(20),
  style: z.string().trim().max(100).optional(),
  useCase: z.string().trim().max(100).optional(),
  platform: z.string().trim().max(60).optional(),
  conversationId: z.string().min(1).optional(),
  referenceImageUrl: z.string().url().optional(),
  overlayText: z.string().trim().min(1).max(120).optional(),
});

const createVariationSchema = z.object({
  sourceAssetId: z.string().min(1),
  aspectRatio: z.string().trim().min(1).max(20),
  prompt: z.string().trim().max(2000).optional(),
  count: z.number().int().min(1).max(8).optional(),
  conversationId: z.string().min(1).optional(),
});

/** Signs a direct browser upload for a reference image. Sending the bytes through a server function
 * failed above ~3 MB: Vercel caps request bodies at 4.5 MB. */
export const getReferenceImageUploadSignature = createServerFn({ method: "POST" }).handler(
  async (): Promise<UploadSignature> => {
    const userId = await requireUserId();
    await assertStorageSpace("files");
    return createUploadSignature(uploadFolder("references", userId));
  },
);

export const generateImageAction = createServerFn({ method: "POST" })
  .validator((input: unknown) => generateImageSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await enforceAiRateLimit(userId);
    if (data.conversationId) {
      await assertOwnedConversation(userId, data.conversationId);
    }
    const account = await getOrInitCreditAccount(userId);
    const planId = account.planId as PlanId;
    if (data.referenceImageUrl && !hasFeature(planId, "image.referenceImage")) {
      throw new FeatureNotAvailableError("image.referenceImage");
    }
    const batchLimit = maxImageBatch(planId);
    if (data.count > batchLimit) {
      throw new BatchLimitExceededError(batchLimit, data.count);
    }
    const cost = imageCost(data.count);
    await checkGlobalImageCapacity();
    const startedAt = new Date();
    const { conversationId, style, useCase, platform, referenceImageUrl, overlayText, ...rest } =
      data;
    const input = {
      ...rest,
      ...(style !== undefined ? { style } : {}),
      ...(useCase !== undefined ? { useCase } : {}),
      ...(platform !== undefined ? { platform } : {}),
      ...(referenceImageUrl !== undefined ? { referenceImageUrl } : {}),
      ...(overlayText !== undefined ? { overlayText } : {}),
    };
    await assertNotDuplicateSubmission({
      userId,
      feature: "image-studio",
      operation: "image.generate",
      clientData: input,
    });

    return withCredits(userId, cost, async () => {
      try {
        const result = await generateImages({
          userId,
          ...input,
          ...(conversationId !== undefined ? { conversationId } : {}),
        });
        await db.insert(aiGenerations).values(toDbGeneration(userId, result.generation));
        await persistImageAssets(userId, result.generation.id, result.assets);
        return { ...result, generation: toSerializableGeneration(result.generation) };
      } catch (error) {
        await recordFailedGeneration({
          userId,
          operation: "image.generate",
          ...(conversationId !== undefined ? { conversationId } : {}),
          input,
          error,
          startedAt,
        });
        throw error;
      }
    });
  });

export const createImageVariationAction = createServerFn({ method: "POST" })
  .validator((input: unknown) => createVariationSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await enforceAiRateLimit(userId);
    if (data.conversationId) {
      await assertOwnedConversation(userId, data.conversationId);
    }
    const sourceAsset = await loadOwnedAsset(userId, data.sourceAssetId);
    const cost = imageCost(data.count ?? 1);
    await checkGlobalImageCapacity();
    const startedAt = new Date();
    const { conversationId, prompt, count, ...rest } = data;
    const input = {
      ...rest,
      ...(prompt !== undefined ? { prompt } : {}),
      ...(count !== undefined ? { count } : {}),
    };
    await assertNotDuplicateSubmission({
      userId,
      feature: "image-studio",
      operation: "image.variation",
      clientData: input,
    });

    return withCredits(userId, cost, async () => {
      try {
        const result = await createVariation({
          userId,
          ...input,
          sourceAssetUrl: sourceAsset.url,
          ...(conversationId !== undefined ? { conversationId } : {}),
        });
        await db.insert(aiGenerations).values(toDbGeneration(userId, result.generation));
        await persistImageAssets(userId, result.generation.id, result.assets, {
          sourceAssetId: data.sourceAssetId,
        });
        return { ...result, generation: toSerializableGeneration(result.generation) };
      } catch (error) {
        await recordFailedGeneration({
          userId,
          operation: "image.variation",
          ...(conversationId !== undefined ? { conversationId } : {}),
          input,
          error,
          startedAt,
        });
        throw error;
      }
    });
  });
