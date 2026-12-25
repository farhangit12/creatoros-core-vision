import { withWaitingSignal } from "./waiting";
import { createServerFn } from "@tanstack/react-start";
import {
  assertOwnedConversation,
  assertOwnReference,
  loadOwnedAsset,
  recordFailedGeneration,
  toDbGeneration,
  toSerializableGeneration,
} from "@/lib/server/ai/generation-records";
import { UserError } from "@/lib/errors";
import { requireUserId } from "@/lib/server/require-user";
import { assertStorageSpace } from "@/lib/server/free-limits";
import { z } from "zod";
import { db } from "@/db";
import { aiAssets, aiGenerations } from "@/db/schema";
import { createVariation, generateImages } from "@/lib/ai/image-service";
import { writeImagePrompt } from "@/lib/ai/text-service";
import {
  createUploadSignature,
  uploadFolder,
  type UploadSignature,
} from "@/lib/server/files-storage";
import { assertImageCapacity, getOrInitCreditAccount, withCredits } from "@/lib/server/credits";
import { CREDIT_ESTIMATES, imageCost, planOf, type PlanId } from "@/lib/credits";
import { BatchLimitExceededError, FeatureNotAvailableError, hasFeature } from "@/lib/plan-features";
import { assertNotDuplicateSubmission } from "@/lib/server/ai/idempotency";
import type { ImageAsset } from "@/lib/ai/types";
import { enforceAiRateLimit } from "@/lib/server/rate-limit";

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

const generateImageSchema = z
  .object({
    prompt: z.string().trim().min(1, "Prompt is required.").max(2000),
    count: z.number().int().min(1).max(8),
    aspectRatio: z.string().trim().min(1).max(20),
    style: z.string().trim().max(100).optional(),
    useCase: z.string().trim().max(100).optional(),
    platform: z.string().trim().max(60).optional(),
    conversationId: z.string().min(1).optional(),
    referenceImageUrl: z.string().url().max(1000).optional(),
    overlayText: z.string().trim().min(1).max(120).optional(),
    quality: z.enum(["draft", "full"]).default("full"),
  })
  .strict();

const createVariationSchema = z
  .object({
    sourceAssetId: z.string().min(1),
    aspectRatio: z.string().trim().min(1).max(20),
    prompt: z.string().trim().max(2000).optional(),
    count: z.number().int().min(1).max(8).optional(),
    conversationId: z.string().min(1).optional(),
  })
  .strict();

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
    await assertOwnReference(userId, data.referenceImageUrl);
    const batchLimit = planOf(planId).imagesAtOnce;
    if (data.count > batchLimit) {
      throw new BatchLimitExceededError(batchLimit, data.count);
    }
    const cost = imageCost({
      kind: "image",
      aspectRatio: data.aspectRatio,
      quality: data.quality,
      hasReference: Boolean(data.referenceImageUrl),
      count: data.count,
    });
    await assertImageCapacity(planId);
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

    return withWaitingSignal((onBusy) =>
      withCredits(
        userId,
        cost,
        async () => {
          try {
            const result = await generateImages({
              userId,
              onBusy,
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
        },
        "image_generation",
      ),
    );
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
    const { planId } = await getOrInitCreditAccount(userId);
    const requested = data.count ?? 1;
    const batchLimit = planOf(planId).imagesAtOnce;
    if (requested > batchLimit) throw new BatchLimitExceededError(batchLimit, requested);
    const cost = imageCost({
      kind: "image",
      aspectRatio: data.aspectRatio,
      hasReference: true,
      count: requested,
    });
    await assertImageCapacity(planId);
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

    return withWaitingSignal((onBusy) =>
      withCredits(
        userId,
        cost,
        async () => {
          try {
            const result = await createVariation({
              userId,
              onBusy,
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
        },
        "image_generation",
      ),
    );
  });

const imagePromptSchema = z.object({ idea: z.string().trim().min(3).max(500) }).strict();

/** "Add detail": rewrites a short idea into a fuller prompt, which the user sees and can change. */
export const writeImagePromptAction = createServerFn({ method: "POST" })
  .validator((input: unknown) => imagePromptSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await enforceAiRateLimit(userId);
    const result = await withCredits(userId, CREDIT_ESTIMATES.imagePrompt, async () => {
      const written = await writeImagePrompt({ userId, idea: data.idea });
      await db.insert(aiGenerations).values(toDbGeneration(userId, written.generation));
      return written;
    });
    return { prompt: result.prompt };
  });
