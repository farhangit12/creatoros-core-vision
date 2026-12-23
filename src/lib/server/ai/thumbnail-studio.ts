import { createServerFn } from "@tanstack/react-start";
import {
  assertOwnedConversation,
  recordFailedGeneration,
  toDbGeneration,
  toSerializableGeneration,
} from "@/lib/server/ai/generation-records";
import { requireUserId } from "@/lib/server/require-user";
import { z } from "zod";
import { db } from "@/db";
import { aiAssets, aiGenerations } from "@/db/schema";
import { generateThumbnails } from "@/lib/ai/image-service";
import { checkAndReserveCredits, checkGlobalImageCapacity, deductCredits, getOrInitCreditAccount } from "@/lib/server/credits";
import { imageCost, type PlanId } from "@/lib/credits";
import { BatchLimitExceededError, FeatureNotAvailableError, hasFeature, maxThumbnailBatch } from "@/lib/plan-features";
import { assertNotDuplicateSubmission } from "@/lib/server/ai/idempotency";
import type { ThumbnailVariation } from "@/lib/ai/types";
import { enforceAiRateLimit } from "@/lib/server/rate-limit";

async function persistThumbnailAssets(
  userId: string,
  generationId: string,
  variations: ThumbnailVariation[],
): Promise<void> {
  if (variations.length === 0) return;
  await db.insert(aiAssets).values(
    variations.map((variation) => ({
      id: variation.asset.id,
      userId,
      generationId,
      assetType: "thumbnail",
      url: variation.asset.url,
      variantIndex: variation.asset.variantIndex,
      width: variation.asset.width,
      height: variation.asset.height,
      metadata: {
        label: variation.label,
        recommended: variation.recommended,
        rationale: variation.rationale,
      },
    })),
  );
}

const generateThumbnailSchema = z.object({
  topic: z.string().trim().min(1, "Topic is required.").max(300),
  aspectRatio: z.string().trim().min(1).max(20),
  // ASCEND A3-B: locked to 1-2 (never 4) to bound Cloudflare/Cloudinary
  // concurrency -- see image-service.ts and cloudflare.ts's Promise.all.
  count: z.number().int().min(1).max(2).optional(),
  style: z.string().trim().max(100).optional(),
  platform: z.string().trim().max(60).optional(),
  conversationId: z.string().min(1).optional(),
  referenceImageUrl: z.string().url().optional(),
});

export const generateThumbnailAction = createServerFn({ method: "POST" })
  .validator((input: unknown) => generateThumbnailSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await enforceAiRateLimit(userId);
    if (data.conversationId) {
      await assertOwnedConversation(userId, data.conversationId);
    }
    const account = await getOrInitCreditAccount(userId);
    const planId = account.planId as PlanId;
    if (data.referenceImageUrl && !hasFeature(planId, "thumbnail.referenceImage")) {
      throw new FeatureNotAvailableError("thumbnail.referenceImage");
    }
    const requestedCount = data.count ?? 1;
    const batchLimit = maxThumbnailBatch(planId);
    if (requestedCount > batchLimit) {
      throw new BatchLimitExceededError(batchLimit, requestedCount);
    }
    const cost = imageCost(requestedCount);
    await checkAndReserveCredits(userId, cost);
    await checkGlobalImageCapacity();
    const startedAt = new Date();
    const { conversationId, style, platform, count, referenceImageUrl, ...rest } = data;
    const input = {
      ...rest,
      count: count ?? 1,
      ...(style !== undefined ? { style } : {}),
      ...(platform !== undefined ? { platform } : {}),
      ...(referenceImageUrl !== undefined ? { referenceImageUrl } : {}),
    };
    await assertNotDuplicateSubmission({
      userId,
      feature: "thumbnail-studio",
      operation: "thumbnail.generate",
      clientData: input,
    });

    try {
      const result = await generateThumbnails({
        userId,
        ...input,
        ...(conversationId !== undefined ? { conversationId } : {}),
      });
      await db.insert(aiGenerations).values(toDbGeneration(userId, result.generation));
      await persistThumbnailAssets(userId, result.generation.id, result.variations);
      await deductCredits({ userId, cost, generationId: result.generation.id });
      return { ...result, generation: toSerializableGeneration(result.generation) };
    } catch (error) {
      await recordFailedGeneration({
        userId,
        operation: "thumbnail.generate",
        ...(conversationId !== undefined ? { conversationId } : {}),
        input,
        error,
        startedAt,
      });
      throw error;
    }
  });
