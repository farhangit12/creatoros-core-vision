import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { aiConversations, aiGenerations } from "@/db/schema";
import type { ImageOperation, TextOperation } from "@/lib/ai/operations";
import { resolveOperation } from "@/lib/ai/registry";
import type { GenerationRecord } from "@/lib/ai/types";
import { UserError } from "@/lib/errors";

// Shared by chat and the three studios: how an AI call is stored and returned.

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export function toSerializableGeneration(generation: GenerationRecord) {
  return { ...generation, input: generation.input as Json, output: generation.output as Json };
}

export async function assertOwnedConversation(
  userId: string,
  conversationId: string,
): Promise<void> {
  const [conversation] = await db
    .select({ id: aiConversations.id })
    .from(aiConversations)
    .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, userId)));
  if (!conversation) {
    throw new UserError("Conversation not found.");
  }
}

export function toDbGeneration(userId: string, generation: GenerationRecord) {
  return {
    id: generation.id,
    userId,
    conversationId: generation.conversationId,
    feature: generation.feature,
    operation: generation.operation,
    provider: generation.provider,
    model: generation.model,
    status: generation.status,
    input: generation.input,
    output: generation.output,
    errorMessage: generation.errorMessage,
    promptTokens: generation.usage?.promptTokens ?? null,
    completionTokens: generation.usage?.completionTokens ?? null,
    totalTokens: generation.usage?.totalTokens ?? null,
    costCents: generation.costCents,
    costMicros: generation.costMicros,
    durationMs: generation.durationMs,
    createdAt: new Date(generation.createdAt),
    completedAt: generation.completedAt ? new Date(generation.completedAt) : null,
  };
}

export async function recordFailedGeneration(params: {
  userId: string;
  operation: TextOperation | ImageOperation;
  conversationId?: string | null;
  input: unknown;
  error: unknown;
  startedAt: Date;
}): Promise<void> {
  const config = resolveOperation(params.operation);
  const completedAt = new Date();
  await db.insert(aiGenerations).values({
    id: crypto.randomUUID(),
    userId: params.userId,
    conversationId: params.conversationId ?? null,
    feature: config.feature,
    operation: config.operation,
    provider: config.provider,
    model: config.model,
    status: "failed",
    input: params.input,
    output: null,
    errorMessage: params.error instanceof Error ? params.error.message : "Generation failed.",
    durationMs: completedAt.getTime() - params.startedAt.getTime(),
    createdAt: params.startedAt,
    completedAt,
  });
}
