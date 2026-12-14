import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auth } from "@/lib/auth";
import { aiConversations, aiGenerations, aiMessages } from "@/db/schema";
import { chat } from "@/lib/ai/text-service";
import { GenerationCancelledError } from "@/lib/ai/providers/types";
import { resolveOperation } from "@/lib/ai/registry";
import type { ChatMessage, ChatRole, GenerationRecord } from "@/lib/ai/types";
import { buildAttachmentContext } from "@/lib/server/ai/chat-attachments";
import { createUploadSignature, type UploadSignature } from "@/lib/server/files-storage";
import { checkAndReserveCredits, deductCredits, getOrInitCreditAccount } from "@/lib/server/credits";
import { CREDIT_COSTS, type PlanId } from "@/lib/credits";
import { FeatureNotAvailableError, hasFeature } from "@/lib/plan-features";
import { enforceAiRateLimit } from "@/lib/server/rate-limit";
import { fitToBudget } from "@/lib/ai/context";
import { generateText } from "@/lib/ai/router";
import { summarizeDropped } from "@/lib/ai/summarize";
import { UNTRUSTED_RULE, detectInjection, sanitizeOutput, wrapUntrusted } from "@/lib/ai/guardrails";
import { logger } from "@/lib/server/logger";
import { buildRetrievalContext } from "@/lib/server/knowledge";

export type ConversationRecord = typeof aiConversations.$inferSelect;
export type MessageRecord = typeof aiMessages.$inferSelect;

// Input-token budget for the conversation window sent to the model per turn.
const CHAT_CONTEXT_BUDGET_TOKENS = 6000;
const MAX_ASSISTANT_CHARS = 20_000;

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

function toSerializableMessage(row: MessageRecord) {
  return { ...row, metadata: row.metadata as Json };
}

function toSerializableGeneration(generation: GenerationRecord) {
  return { ...generation, input: generation.input as Json, output: generation.output as Json };
}

async function requireUserId(): Promise<string> {
  const session = await auth.api.getSession({ headers: getRequest().headers });
  if (!session) {
    throw new Error("Not authenticated.");
  }
  return session.user.id;
}

function assertRow<T>(row: T | undefined, message: string): T {
  if (!row) {
    throw new Error(message);
  }
  return row;
}

const TITLE_MAX_LENGTH = 60;

/** Derived from the user's own first message -- real content, not a
 * placeholder, and costs no extra AI call/credits. */
function deriveConversationTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New chat";
  if (cleaned.length <= TITLE_MAX_LENGTH) return cleaned;
  return `${cleaned.slice(0, TITLE_MAX_LENGTH).trimEnd()}…`;
}

async function loadOwnedConversation(userId: string, conversationId: string): Promise<ConversationRecord> {
  const [conversation] = await db
    .select()
    .from(aiConversations)
    .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, userId)));
  return assertRow(conversation, "Conversation not found.");
}

function toDbGeneration(userId: string, generation: GenerationRecord) {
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

async function recordFailedGeneration(params: {
  userId: string;
  conversationId: string;
  input: unknown;
  error: unknown;
  startedAt: Date;
}): Promise<void> {
  const config = resolveOperation("chat");
  const completedAt = new Date();
  await db.insert(aiGenerations).values({
    id: crypto.randomUUID(),
    userId: params.userId,
    conversationId: params.conversationId,
    feature: config.feature,
    operation: config.operation,
    provider: config.provider,
    model: config.model,
    status: "failed",
    input: params.input,
    output: null,
    errorMessage: params.error instanceof Error ? params.error.message : "Chat generation failed.",
    durationMs: completedAt.getTime() - params.startedAt.getTime(),
    createdAt: params.startedAt,
    completedAt,
  });
}

const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
});

const conversationIdSchema = z.object({ conversationId: z.string().min(1) });

const renameConversationSchema = z.object({
  conversationId: z.string().min(1),
  title: z.string().trim().min(1, "Title cannot be empty.").max(200),
});

const attachmentSchema = z.object({
  url: z.string().trim().url(),
  name: z.string().trim().min(1).max(300),
  mimeType: z.string().trim().min(1).max(120),
});

export const sendMessageSchema = z
  .object({
    conversationId: z.string().min(1).optional(),
    content: z.string().trim().max(8000),
    tone: z.string().trim().max(60).optional(),
    attachments: z.array(attachmentSchema).max(5).optional(),
  })
  .refine((v) => v.content.length > 0 || (v.attachments?.length ?? 0) > 0, {
    message: "Message cannot be empty.",
    path: ["content"],
  });

export const listConversations = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  return db
    .select()
    .from(aiConversations)
    .where(and(eq(aiConversations.userId, userId), eq(aiConversations.feature, "chat")))
    .orderBy(desc(aiConversations.updatedAt));
});

export const getConversationMessages = createServerFn({ method: "GET" })
  .validator((input: unknown) => conversationIdSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await loadOwnedConversation(userId, data.conversationId);
    const rows = await db
      .select()
      .from(aiMessages)
      .where(and(eq(aiMessages.conversationId, data.conversationId), eq(aiMessages.userId, userId)))
      .orderBy(aiMessages.createdAt);
    return rows.map(toSerializableMessage);
  });

export const getChatAttachmentUploadSignature = createServerFn({ method: "POST" }).handler(
  async (): Promise<UploadSignature> => {
    const userId = await requireUserId();
    return createUploadSignature(userId, `creatoros-chat-attachments/${userId}`);
  },
);

export const createConversation = createServerFn({ method: "POST" })
  .validator((input: unknown) => createConversationSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const [created] = await db
      .insert(aiConversations)
      .values({ id: crypto.randomUUID(), userId, feature: "chat", title: data.title ?? null })
      .returning();
    return assertRow(created, "Failed to create conversation.");
  });

export type SendMessageInput = z.infer<typeof sendMessageSchema>;

/**
 * One chat turn (auth already done by the caller): limits, credits, persistence,
 * model call. Shared by the non-streaming server fn below and the streaming
 * endpoint (chat-stream.ts) so both enforce exactly the same rules.
 */
export async function runChatTurn(
  userId: string,
  data: SendMessageInput,
  onDelta?: (text: string) => void,
  signal?: AbortSignal,
) {
  await enforceAiRateLimit(userId);
  const account = await getOrInitCreditAccount(userId);
  if (data.attachments?.length && !hasFeature(account.planId as PlanId, "chat.attachments")) {
    throw new FeatureNotAvailableError("chat.attachments");
  }
  await checkAndReserveCredits(userId, CREDIT_COSTS.chat);
  const startedAt = new Date();

  const conversation = data.conversationId
    ? await loadOwnedConversation(userId, data.conversationId)
    : assertRow(
        (
          await db
            .insert(aiConversations)
            .values({ id: crypto.randomUUID(), userId, feature: "chat" })
            .returning()
        )[0],
        "Failed to create conversation.",
      );

  const priorMessages = await db
    .select()
    .from(aiMessages)
    .where(eq(aiMessages.conversationId, conversation.id))
    .orderBy(aiMessages.createdAt);

  const [userMessageRow] = await db
    .insert(aiMessages)
    .values({
      id: crypto.randomUUID(),
      conversationId: conversation.id,
      userId,
      role: "user",
      content: data.content,
      metadata: data.attachments?.length ? { attachments: data.attachments } : null,
    })
    .returning();
  assertRow(userMessageRow, "Failed to store message.");

  // The AI only ever sees attachment content for the turn it was attached
  // to (via this augmented copy) -- the DB's own `content` column stays
  // the clean, user-typed text so the chat thread doesn't show a wall of
  // extracted document text back to the user.
  const attachmentContext = data.attachments?.length
    ? await buildAttachmentContext(data.attachments)
    : "";
  const augmentedContent = attachmentContext
    ? `${wrapUntrusted(attachmentContext)}\n\n${data.content}`.trim()
    : data.content;

  // Log only the matched rule names, never the text (no PII in logs).
  const injection = detectInjection(`${data.content}\n${attachmentContext}`);
  if (injection.flagged) {
    logger.warn("possible prompt injection in chat input", { userId, reasons: injection.reasons });
  }

  const fullThread: ChatMessage[] = [
    ...priorMessages.map((m) => ({ role: m.role as ChatRole, content: m.content })),
    { role: "user" as const, content: augmentedContent },
  ];
  const windowed = fitToBudget(fullThread, CHAT_CONTEXT_BUDGET_TOKENS);
  // Turns that fell out of the window are folded into a short, best-effort summary.
  const earlierSummary = await summarizeDropped(
    conversation.id,
    fullThread.slice(0, fullThread.length - windowed.length),
    async (prompt) => (await generateText("chat", { messages: [{ role: "user", content: prompt }] })).result.content,
  );
  // Retrieval is best-effort: if it fails (or finds nothing) chat still works.
  let retrievalContext: string | null = null;
  if (data.content.trim()) {
    try {
      retrievalContext = await buildRetrievalContext(userId, data.content);
    } catch (error) {
      logger.warn("retrieval failed; continuing without context", {
        userId,
        error: error instanceof Error ? error.message : "unknown",
      });
    }
  }
  const systemMessages: ChatMessage[] = [
    ...(attachmentContext || retrievalContext || earlierSummary
      ? [{ role: "system" as const, content: UNTRUSTED_RULE }]
      : []),
    ...(earlierSummary
      ? [{ role: "system" as const, content: wrapUntrusted(`Summary of the earlier conversation:\n${earlierSummary}`) }]
      : []),
    ...(retrievalContext ? [{ role: "system" as const, content: retrievalContext }] : []),
  ];
  const history: ChatMessage[] = [...systemMessages, ...windowed];

  try {
    const result = await chat({
      userId,
      messages: history,
      conversationId: conversation.id,
      ...(data.tone !== undefined ? { tone: data.tone } : {}),
      ...(onDelta ? { onDelta } : {}),
      ...(signal ? { signal } : {}),
    });
    // Stopped just as the model finished: treat as stopped -- nothing saved, nothing charged.
    if (signal?.aborted) throw new GenerationCancelledError();

    const [assistantRow] = await db
      .insert(aiMessages)
      .values({
        id: crypto.randomUUID(),
        conversationId: conversation.id,
        userId,
        role: "assistant",
        content: sanitizeOutput(result.message.content, MAX_ASSISTANT_CHARS),
      })
      .returning();

    await db.insert(aiGenerations).values(toDbGeneration(userId, result.generation));
    await deductCredits({ userId, cost: CREDIT_COSTS.chat, generationId: result.generation.id });
    const titleUpdate =
      priorMessages.length === 0 && !conversation.title
        ? { title: deriveConversationTitle(data.content) }
        : {};
    await db
      .update(aiConversations)
      .set({ ...titleUpdate, updatedAt: new Date() })
      .where(eq(aiConversations.id, conversation.id));

    return {
      conversationId: conversation.id,
      message: toSerializableMessage(assertRow(assistantRow, "Failed to store assistant message.")),
      generation: toSerializableGeneration(result.generation),
    };
  } catch (error) {
    await recordFailedGeneration({
      userId,
      conversationId: conversation.id,
      input: { messages: history, tone: data.tone },
      error,
      startedAt,
    });
    throw error;
  }
}

export const sendChatMessage = createServerFn({ method: "POST" })
  .validator((input: unknown) => sendMessageSchema.parse(input))
  .handler(async ({ data }) => runChatTurn(await requireUserId(), data));

export const renameConversation = createServerFn({ method: "POST" })
  .validator((input: unknown) => renameConversationSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await loadOwnedConversation(userId, data.conversationId);
    const [updated] = await db
      .update(aiConversations)
      .set({ title: data.title, updatedAt: new Date() })
      .where(and(eq(aiConversations.id, data.conversationId), eq(aiConversations.userId, userId)))
      .returning();
    return assertRow(updated, "Failed to rename conversation.");
  });

export const deleteConversation = createServerFn({ method: "POST" })
  .validator((input: unknown) => conversationIdSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await loadOwnedConversation(userId, data.conversationId);
    await db
      .delete(aiConversations)
      .where(and(eq(aiConversations.id, data.conversationId), eq(aiConversations.userId, userId)));
    return { success: true } as const;
  });

export const clearConversations = createServerFn({ method: "POST" }).handler(async () => {
  const userId = await requireUserId();
  const rows = await db
    .select({ id: aiConversations.id })
    .from(aiConversations)
    .where(and(eq(aiConversations.userId, userId), eq(aiConversations.feature, "chat")));
  if (rows.length === 0) {
    return { deleted: 0 } as const;
  }
  // aiMessages rows cascade-delete with their parent conversation (FK
  // onDelete: "cascade"); aiGenerations.conversationId is set null, not
  // deleted -- matches deleteConversation's single-item behavior.
  await db
    .delete(aiConversations)
    .where(and(eq(aiConversations.userId, userId), eq(aiConversations.feature, "chat")));
  return { deleted: rows.length } as const;
});

export const clearConversationMessages = createServerFn({ method: "POST" })
  .validator((input: unknown) => conversationIdSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await loadOwnedConversation(userId, data.conversationId);
    await db
      .delete(aiMessages)
      .where(and(eq(aiMessages.conversationId, data.conversationId), eq(aiMessages.userId, userId)));
    await db
      .update(aiConversations)
      .set({ updatedAt: new Date() })
      .where(eq(aiConversations.id, data.conversationId));
    return { success: true } as const;
  });
