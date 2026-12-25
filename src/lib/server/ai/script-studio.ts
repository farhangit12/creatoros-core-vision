import { loadPersonalNote } from "./personal-note";
import { withWaitingSignal } from "./waiting";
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
import { aiGenerations } from "@/db/schema";
import { generateScript, rewriteScript } from "@/lib/ai/text-service";
import { getOrInitCreditAccount, withCredits } from "@/lib/server/credits";
import { scriptGenerateCost, scriptRewriteCost, type PlanId } from "@/lib/credits";
import { FeatureNotAvailableError, hasFeature } from "@/lib/plan-features";
import { assertNotDuplicateSubmission } from "@/lib/server/ai/idempotency";
import { enforceAiRateLimit } from "@/lib/server/rate-limit";

const generateScriptSchema = z
  .object({
    topic: z.string().trim().min(1, "Topic is required.").max(300),
    platform: z.string().trim().min(1).max(60),
    contentType: z.string().trim().min(1).max(60),
    duration: z.string().trim().min(1).max(60),
    tone: z.string().trim().min(1).max(60),
    language: z.string().trim().min(1).max(60),
    creativity: z.number().min(0).max(1),
    multiOption: z.boolean(),
    quality: z.enum(["fast", "best"]).default("fast"),
    audience: z.string().trim().max(200).optional(),
    conversationId: z.string().min(1).optional(),
  })
  .strict();

const rewriteScriptSchema = z
  .object({
    sectionText: z.string().trim().min(1, "Section text is required.").max(4000),
    action: z.string().trim().min(1).max(60),
    tone: z.string().trim().min(1).max(60).optional(),
    conversationId: z.string().min(1).optional(),
  })
  .strict();

export const generateScriptAction = createServerFn({ method: "POST" })
  .validator((input: unknown) => generateScriptSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await enforceAiRateLimit(userId);
    if (data.conversationId) {
      await assertOwnedConversation(userId, data.conversationId);
    }
    const account = await getOrInitCreditAccount(userId);
    if (data.multiOption && !hasFeature(account.planId as PlanId, "script.multiOption")) {
      throw new FeatureNotAvailableError("script.multiOption");
    }
    const cost = scriptGenerateCost(data.multiOption, data.quality);
    const startedAt = new Date();
    const { conversationId, audience, ...rest } = data;
    const input = { ...rest, ...(audience !== undefined ? { audience } : {}) };
    await assertNotDuplicateSubmission({
      userId,
      feature: "script-studio",
      operation: "script.generate",
      clientData: input,
    });

    const personal = await loadPersonalNote(userId);
    return withWaitingSignal((onBusy) =>
      withCredits(userId, cost, async () => {
        try {
          const result = await generateScript({
            userId,
            ...input,
            personal,
            onBusy,
            ...(conversationId !== undefined ? { conversationId } : {}),
          });
          await db.insert(aiGenerations).values(toDbGeneration(userId, result.generation));
          return { ...result, generation: toSerializableGeneration(result.generation) };
        } catch (error) {
          await recordFailedGeneration({
            userId,
            operation: "script.generate",
            ...(conversationId !== undefined ? { conversationId } : {}),
            input,
            error,
            startedAt,
          });
          throw error;
        }
      }),
    );
  });

export const rewriteScriptAction = createServerFn({ method: "POST" })
  .validator((input: unknown) => rewriteScriptSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await enforceAiRateLimit(userId);
    if (data.conversationId) {
      await assertOwnedConversation(userId, data.conversationId);
    }
    const cost = scriptRewriteCost();
    const startedAt = new Date();
    const { conversationId, tone, ...rest } = data;
    await assertNotDuplicateSubmission({
      userId,
      feature: "script-studio",
      operation: "script.rewrite",
      clientData: { ...rest, ...(tone !== undefined ? { tone } : {}) },
    });

    return withCredits(userId, cost, async () => {
      try {
        const result = await rewriteScript({
          userId,
          ...rest,
          ...(conversationId !== undefined ? { conversationId } : {}),
          ...(tone !== undefined ? { tone } : {}),
        });
        await db.insert(aiGenerations).values(toDbGeneration(userId, result.generation));
        return { ...result, generation: toSerializableGeneration(result.generation) };
      } catch (error) {
        await recordFailedGeneration({
          userId,
          operation: "script.rewrite",
          ...(conversationId !== undefined ? { conversationId } : {}),
          input: { ...rest, ...(tone !== undefined ? { tone } : {}) },
          error,
          startedAt,
        });
        throw error;
      }
    });
  });
