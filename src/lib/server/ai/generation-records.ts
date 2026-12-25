import { and, eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { aiAssets, aiConversations, aiGenerations, auditLog } from "@/db/schema";
import type { ImageOperation, TextOperation } from "@/lib/ai/operations";
import { resolveOperation } from "@/lib/ai/registry";
import type { GenerationRecord } from "@/lib/ai/types";
import { UserError } from "@/lib/errors";
import { isUploadIn, publicIdFromUrl, uploadFolder } from "@/lib/server/files-storage";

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

export const DELETED_USE_EVENT = "ai_use_deleted";

export function utcMidnightToday(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Deletes the matching creations of one user, or all of them for `undefined` (their pictures' rows go with them). What they used of today's shared AI
 * allowance is kept as two numbers without a user, because the providers still count it. */
export async function deleteGenerations(userId: string, which: SQL | undefined): Promise<number> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .delete(aiGenerations)
      .where(and(eq(aiGenerations.userId, userId), which))
      .returning({
        provider: aiGenerations.provider,
        status: aiGenerations.status,
        tokens: aiGenerations.totalTokens,
        micros: aiGenerations.costMicros,
        createdAt: aiGenerations.createdAt,
      });
    const midnight = utcMidnightToday();
    const counted = rows.filter((r) => r.status === "completed" && r.createdAt >= midnight);
    const total = (provider: string, key: "tokens" | "micros") =>
      counted.reduce((sum, r) => sum + (r.provider === provider ? (r[key] ?? 0) : 0), 0);
    const metadata = { tokens: total("groq", "tokens"), micros: total("cloudflare", "micros") };
    if (metadata.tokens > 0 || metadata.micros > 0) {
      await tx
        .insert(auditLog)
        .values({ id: crypto.randomUUID(), event: DELETED_USE_EVENT, metadata });
    }
    return rows.length;
  });
}

/** A reference picture comes from the browser as an address, so it must be this person's own: uploaded as a
 * reference, or made here (perhaps edited since, which only changes the middle of the address). */
export async function assertOwnReference(userId: string, url: string | undefined): Promise<void> {
  if (!url || isUploadIn(uploadFolder("references", userId), url)) return;
  const publicId = publicIdFromUrl(url);
  const [made] = publicId
    ? await db
        .select({ id: aiAssets.id })
        .from(aiAssets)
        .where(
          and(
            eq(aiAssets.userId, userId),
            sql`position(${`/${publicId}.`} in ${aiAssets.url}) > 0`,
          ),
        )
        .limit(1)
    : [];
  if (!made) throw new UserError("Upload the reference image again and retry.");
}

export async function loadOwnedAsset(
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
