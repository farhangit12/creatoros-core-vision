import { loadPersonalNote } from "./personal-note";
import { createServerFn } from "@tanstack/react-start";
import {
  type Json,
  recordFailedGeneration,
  toDbGeneration,
  toSerializableGeneration,
} from "@/lib/server/ai/generation-records";
import { MAX_LIST_ROWS } from "@/lib/server/list-limit";
import { offsetSchema, parsePage, type PageInput } from "@/lib/server/page-input";
import { requireUserId } from "@/lib/server/require-user";
import { assertStorageSpace } from "@/lib/server/free-limits";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { aiConversations, aiGenerations, aiMessages } from "@/db/schema";
import { chat } from "@/lib/ai/text-service";
import { GenerationCancelledError } from "@/lib/ai/providers/types";
import type { ChatMessage, ChatRole, TokenUsage } from "@/lib/ai/types";
import { buildAttachmentContext } from "@/lib/server/ai/chat-attachments";
import {
  createUploadSignature,
  deleteStoredFiles,
  isUploadIn,
  uploadFolder,
  type UploadSignature,
} from "@/lib/server/files-storage";
import { UserError } from "@/lib/errors";
import { getOrInitCreditAccount, withCredits } from "@/lib/server/credits";
import { CREDIT_ESTIMATES } from "@/lib/credits";
import { enforceAiRateLimit } from "@/lib/server/rate-limit";
import { fitToBudget } from "@/lib/ai/context";
import { generateText } from "@/lib/ai/router";
import { summarizeDropped } from "@/lib/ai/summarize";
import {
  UNTRUSTED_RULE,
  detectInjection,
  sanitizeOutput,
  wrapUntrusted,
} from "@/lib/ai/guardrails";
import { logger } from "@/lib/server/logger";
import { buildRetrievalContext } from "@/lib/server/knowledge";

export type ConversationRecord = typeof aiConversations.$inferSelect;
export type MessageRecord = typeof aiMessages.$inferSelect;

// Input-token budget for the conversation window sent to the model per turn.
const CHAT_CONTEXT_BUDGET_TOKENS = 6000;
const MAX_ASSISTANT_CHARS = 20_000;

function toSerializableMessage(row: MessageRecord) {
  return { ...row, metadata: row.metadata as Json };
}

function assertRow<T>(row: T | undefined, message: string): T {
  if (!row) {
    throw new Error(message);
  }
  return row;
}

function addUsage(a: TokenUsage | null, b: TokenUsage | null): TokenUsage | null {
  if (!a || !b) return a ?? b;
  return {
    promptTokens: a.promptTokens + b.promptTokens,
    completionTokens: a.completionTokens + b.completionTokens,
    totalTokens: a.totalTokens + b.totalTokens,
  };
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

async function loadOwnedConversation(
  userId: string,
  conversationId: string,
): Promise<ConversationRecord> {
  const [conversation] = await db
    .select()
    .from(aiConversations)
    .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, userId)));
  if (!conversation) throw new UserError("Conversation not found.");
  return conversation;
}

const conversationIdSchema = z.object({ conversationId: z.string().min(1) }).strict();
const messagesSchema = conversationIdSchema.extend({ offset: offsetSchema });

const renameConversationSchema = z
  .object({
    conversationId: z.string().min(1),
    title: z.string().trim().min(1, "Title cannot be empty.").max(200),
  })
  .strict();

const attachmentSchema = z
  .object({
    url: z.string().trim().url().max(1000),
    name: z.string().trim().min(1).max(300),
    mimeType: z.string().trim().min(1).max(120),
  })
  .strict();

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

export const listConversations = createServerFn({ method: "GET" })
  .validator((input: PageInput) => parsePage(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    return db
      .select()
      .from(aiConversations)
      .where(and(eq(aiConversations.userId, userId), eq(aiConversations.feature, "chat")))
      .orderBy(desc(aiConversations.updatedAt), aiConversations.id)
      .limit(MAX_LIST_ROWS)
      .offset(data.offset);
  });

export const getConversationMessages = createServerFn({ method: "GET" })
  .validator((input: { conversationId: string; offset?: number }) => messagesSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await loadOwnedConversation(userId, data.conversationId);
    const rows = await db
      .select()
      .from(aiMessages)
      .where(and(eq(aiMessages.conversationId, data.conversationId), eq(aiMessages.userId, userId)))
      .orderBy(aiMessages.createdAt, aiMessages.id)
      .limit(MAX_LIST_ROWS)
      .offset(data.offset);
    return rows.map(toSerializableMessage);
  });

export const getChatAttachmentUploadSignature = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({ mimeType: z.string().min(1).max(120) })
      .strict()
      .parse(input),
  )
  .handler(async ({ data }): Promise<UploadSignature> => {
    const userId = await requireUserId();
    await assertStorageSpace("files");
    return createUploadSignature(uploadFolder("chat-attachments", userId), data.mimeType);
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
  onBusy?: () => void,
) {
  await enforceAiRateLimit(userId);
  const folder = uploadFolder("chat-attachments", userId);
  if (data.attachments?.some((file) => !isUploadIn(folder, file.url)))
    throw new UserError("That attachment couldn't be verified. Attach the file again.");
  await getOrInitCreditAccount(userId);
  return withCredits(userId, CREDIT_ESTIMATES.chat, () =>
    answerMessage(userId, data, onDelta, signal, onBusy),
  );
}

async function answerMessage(
  userId: string,
  data: SendMessageInput,
  onDelta?: (text: string) => void,
  signal?: AbortSignal,
  onBusy?: () => void,
) {
  const startedAt = new Date();
  const personalPromise = loadPersonalNote(userId);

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

  const priorMessages = (
    await db
      .select({ role: aiMessages.role, content: aiMessages.content })
      .from(aiMessages)
      .where(eq(aiMessages.conversationId, conversation.id))
      .orderBy(desc(aiMessages.createdAt))
      .limit(MAX_LIST_ROWS)
  ).reverse();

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
  let summaryUsage: TokenUsage | null = null;
  const earlierSummary = await summarizeDropped(
    conversation.id,
    fullThread.slice(0, fullThread.length - windowed.length),
    async (prompt) => {
      // Not worth waiting for when the AI is busy: the reply itself comes first.
      const request = { messages: [{ role: "user" as const, content: prompt }] };
      const { result } = await generateText("chat", request, undefined, undefined, false);
      summaryUsage = result.usage;
      return result.content;
    },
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
  const personal = await personalPromise;
  const systemMessages: ChatMessage[] = [
    ...(attachmentContext || retrievalContext || earlierSummary
      ? [{ role: "system" as const, content: UNTRUSTED_RULE }]
      : []),
    ...(earlierSummary
      ? [
          {
            role: "system" as const,
            content: wrapUntrusted(`Summary of the earlier conversation:\n${earlierSummary}`),
          },
        ]
      : []),
    ...(retrievalContext ? [{ role: "system" as const, content: retrievalContext }] : []),
  ];
  const history: ChatMessage[] = [...systemMessages, ...windowed];

  try {
    const result = await chat({
      userId,
      messages: history,
      personal,
      conversationId: conversation.id,
      ...(data.tone !== undefined ? { tone: data.tone } : {}),
      ...(onDelta ? { onDelta } : {}),
      ...(signal ? { signal } : {}),
      ...(onBusy ? { onBusy } : {}),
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

    // The summary is part of this turn, so its tokens are recorded and charged with it.
    const generation = {
      ...result.generation,
      usage: addUsage(result.generation.usage, summaryUsage),
    };
    await db.insert(aiGenerations).values(toDbGeneration(userId, generation));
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
      usedBackup: result.usedBackup,
      generation: toSerializableGeneration(generation),
    };
  } catch (error) {
    await recordFailedGeneration({
      userId,
      operation: "chat",
      conversationId: conversation.id,
      input: { tone: data.tone },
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

/** What a chat leaves outside its own rows: attached files, and the copy of the text that usage records kept
 * until December 2026. Pass no id for all of the person's chats. */
async function removeChatTraces(userId: string, conversationId?: string): Promise<void> {
  const rows = await db
    .select({ metadata: aiMessages.metadata })
    .from(aiMessages)
    .where(
      and(
        eq(aiMessages.userId, userId),
        isNotNull(aiMessages.metadata),
        conversationId ? eq(aiMessages.conversationId, conversationId) : undefined,
      ),
    );
  const folder = uploadFolder("chat-attachments", userId);
  const urls = rows
    .flatMap((row) => (row.metadata as { attachments?: { url: string }[] }).attachments ?? [])
    .map((file) => file.url)
    .filter((url) => isUploadIn(folder, url));
  await deleteStoredFiles([...new Set(urls)]);
  await db
    .update(aiGenerations)
    .set({ input: null, output: null })
    .where(
      and(
        eq(aiGenerations.userId, userId),
        eq(aiGenerations.operation, "chat"),
        conversationId ? eq(aiGenerations.conversationId, conversationId) : undefined,
      ),
    );
}

export const deleteConversation = createServerFn({ method: "POST" })
  .validator((input: unknown) => conversationIdSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await loadOwnedConversation(userId, data.conversationId);
    await removeChatTraces(userId, data.conversationId);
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
  await removeChatTraces(userId);
  // Messages go with their conversation; the usage records stay for the totals, without any text.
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
    await removeChatTraces(userId, data.conversationId);
    await db
      .delete(aiMessages)
      .where(
        and(eq(aiMessages.conversationId, data.conversationId), eq(aiMessages.userId, userId)),
      );
    await db
      .update(aiConversations)
      .set({ updatedAt: new Date() })
      .where(eq(aiConversations.id, data.conversationId));
    return { success: true } as const;
  });
