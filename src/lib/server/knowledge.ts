import { createServerFn } from "@tanstack/react-start";
import { UserError } from "@/lib/errors";
import { requireUserId } from "@/lib/server/require-user";
import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "@/db";
import { aiMemory, documentChunk, files } from "@/db/schema";
import { chunkText } from "@/lib/ai/chunker";
import { getEmbedder } from "@/lib/ai/embeddings";
import { renderPrompt } from "@/lib/ai/prompts";
import { bestHits } from "@/lib/rag/rank";
import { extractPlainText } from "@/lib/server/ai/chat-attachments";
import { assertStorageSpace } from "@/lib/server/free-limits";
import { holdCredits, releaseCredits, settleCredits } from "@/lib/server/credits";
import { indexCost } from "@/lib/credits";
import { enforceAiRateLimit } from "@/lib/server/rate-limit";

// Requires drizzle/0011_ai_memory_rag_agents.sql. Every query filters by userId
// in the query itself (retrieval is access-filtered, never post-filtered).

const MAX_CHUNKS_PER_FILE = 200;
const MAX_CANDIDATE_CHUNKS = 2000;
const MAX_CANDIDATE_MEMORIES = 500;
const MAX_INDEX_CHARS = 100_000;
const MAX_MEMORIES_PER_USER = 500;

/** Cosine similarity, computed by Postgres: sending 2,000 vectors here instead is about 17 MB per message. */
function similarityTo(query: number[], embedding: AnyPgColumn) {
  const vector = sql`${`{${query.join(",")}}`}::float8[]`;
  return sql<number>`(
    select coalesce(sum(a * b) / nullif(sqrt(sum(a * a)) * sqrt(sum(b * b)), 0), 0)
    from unnest(${embedding}, ${vector}) as pair(a, b)
  )`;
}

/** Top-k relevant excerpts (file chunks + memories) for this user only. */
export async function retrieveContext(userId: string, query: string, k = 4) {
  const ownChunks = eq(documentChunk.userId, userId);
  const ownMemories = and(
    eq(aiMemory.userId, userId),
    isNull(aiMemory.deletedAt),
    isNotNull(aiMemory.embedding),
  );
  // Most people have nothing saved yet: then neither the embedding call nor the search is needed.
  const [[chunk], [memory]] = await Promise.all([
    db.select({ id: documentChunk.id }).from(documentChunk).where(ownChunks).limit(1),
    db.select({ id: aiMemory.id }).from(aiMemory).where(ownMemories).limit(1),
  ]);
  if (!chunk && !memory) return [];

  const queryVector = (await getEmbedder().embed([query]))[0]!;
  const sameSize = (embedding: AnyPgColumn) =>
    sql`cardinality(${embedding}) = ${queryVector.length}`;
  const chunkSource = db
    .select({ content: documentChunk.content, embedding: documentChunk.embedding })
    .from(documentChunk)
    .where(and(ownChunks, sameSize(documentChunk.embedding)))
    .limit(MAX_CANDIDATE_CHUNKS)
    .as("own_chunks");
  const memorySource = db
    .select({ content: aiMemory.content, embedding: aiMemory.embedding })
    .from(aiMemory)
    .where(and(ownMemories, sameSize(aiMemory.embedding)))
    .limit(MAX_CANDIDATE_MEMORIES)
    .as("own_memories");
  const [chunks, memories] = await Promise.all([
    db
      .select({
        content: chunkSource.content,
        score: similarityTo(queryVector, chunkSource.embedding).as("score"),
      })
      .from(chunkSource)
      .orderBy(desc(sql`score`))
      .limit(k),
    db
      .select({
        content: memorySource.content,
        score: similarityTo(queryVector, memorySource.embedding).as("score"),
      })
      .from(memorySource)
      .orderBy(desc(sql`score`))
      .limit(k),
  ]);
  return bestHits(
    [
      ...chunks.map((c) => ({ ...c, sourceType: "document" })),
      ...memories.map((m) => ({ ...m, sourceType: "memory" })),
    ],
    k,
  );
}

/** System-prompt text for retrieved excerpts, or null when nothing relevant was found. */
export async function buildRetrievalContext(userId: string, query: string): Promise<string | null> {
  const hits = await retrieveContext(userId, query, 4);
  if (hits.length === 0) return null;
  const excerpts = hits.map((h) => `(${h.sourceType}) ${h.content}`).join("\n---\n");
  return renderPrompt("rag.context", { excerpts }).text;
}

const fileIdSchema = z.object({ fileId: z.string().min(1).max(100) }).strict();

export const indexFileAction = createServerFn({ method: "POST" })
  .validator((input: unknown) => fileIdSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await enforceAiRateLimit(userId);
    const [file] = await db
      .select()
      .from(files)
      .where(and(eq(files.id, data.fileId), eq(files.userId, userId)))
      .limit(1);
    if (!file) throw new UserError("File not found."); // same answer for "not yours" and "missing"

    await assertStorageSpace("database");
    const text = await extractPlainText(file.url, file.mimeType, MAX_INDEX_CHARS);
    const chunks = chunkText(text).slice(0, MAX_CHUNKS_PER_FILE);
    if (chunks.length === 0) throw new UserError("There is no readable text in this file.");
    const hold = await holdCredits(userId, indexCost(text.length), "knowledge_index");
    try {
      await replaceIndex(userId, file.id, chunks, await getEmbedder().embed(chunks));
    } catch (error) {
      await releaseCredits(hold);
      throw error;
    }
    return { indexedChunks: chunks.length, credits: await settleCredits(hold, hold.held) };
  });

/** Derived, regenerable index rows only: replaced atomically so edits never leave stale text. */
async function replaceIndex(
  userId: string,
  fileId: string,
  chunks: string[],
  vectors: number[][],
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .delete(documentChunk)
      .where(and(eq(documentChunk.userId, userId), eq(documentChunk.fileId, fileId)));
    await tx.insert(documentChunk).values(
      chunks.map((content, i) => ({
        id: crypto.randomUUID(),
        userId,
        fileId,
        chunkIndex: i,
        content,
        embedding: vectors[i]!,
      })),
    );
  });
}

const memoryContentSchema = z.object({ content: z.string().trim().min(1).max(2000) }).strict();
const memoryIdSchema = z.object({ id: z.string().min(1).max(100) }).strict();

/** Shared by the createMemory server fn and the agent's save_memory tool. */
export async function createMemoryForUser(userId: string, content: string) {
  const existing = await db
    .select({ id: aiMemory.id })
    .from(aiMemory)
    .where(and(eq(aiMemory.userId, userId), isNull(aiMemory.deletedAt)))
    .limit(MAX_MEMORIES_PER_USER);
  if (existing.length >= MAX_MEMORIES_PER_USER)
    throw new UserError("Memory limit reached. Delete some memories first.");
  const embedding = (await getEmbedder().embed([content]))[0]!;
  const [row] = await db
    .insert(aiMemory)
    .values({ id: crypto.randomUUID(), userId, content, embedding })
    .returning();
  return row!;
}

export const listMemories = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  const rows = await db
    .select({ id: aiMemory.id, content: aiMemory.content, createdAt: aiMemory.createdAt })
    .from(aiMemory)
    .where(and(eq(aiMemory.userId, userId), isNull(aiMemory.deletedAt)))
    .orderBy(desc(aiMemory.createdAt))
    .limit(MAX_MEMORIES_PER_USER);
  return rows;
});

export const createMemory = createServerFn({ method: "POST" })
  .validator((input: unknown) => memoryContentSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await enforceAiRateLimit(userId);
    const row = await createMemoryForUser(userId, data.content);
    return { id: row.id };
  });

export const updateMemory = createServerFn({ method: "POST" })
  .validator((input: unknown) => memoryContentSchema.merge(memoryIdSchema).strict().parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await enforceAiRateLimit(userId);
    const mine = and(
      eq(aiMemory.id, data.id),
      eq(aiMemory.userId, userId),
      isNull(aiMemory.deletedAt),
    );
    // Checked first so an id that is not theirs never costs an embedding call.
    const [found] = await db.select({ id: aiMemory.id }).from(aiMemory).where(mine).limit(1);
    if (!found) throw new UserError("Memory not found.");
    const embedding = (await getEmbedder().embed([data.content]))[0]!;
    await db
      .update(aiMemory)
      .set({ content: data.content, embedding, updatedAt: new Date() })
      .where(mine);
    return { ok: true };
  });

export const deleteMemory = createServerFn({ method: "POST" })
  .validator((input: unknown) => memoryIdSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const updated = await db
      .update(aiMemory)
      .set({ deletedAt: new Date(), content: "", embedding: null }) // The text itself is gone at once.
      .where(and(eq(aiMemory.id, data.id), eq(aiMemory.userId, userId), isNull(aiMemory.deletedAt)))
      .returning({ id: aiMemory.id });
    if (updated.length === 0) throw new UserError("Memory not found.");
    return { ok: true };
  });

/** Per-file chunk counts for this user's indexed files. */
export const listIndexedFiles = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  return db
    .select({ fileId: documentChunk.fileId, chunks: sql<number>`count(*)::int` })
    .from(documentChunk)
    .where(eq(documentChunk.userId, userId))
    .groupBy(documentChunk.fileId)
    .limit(1000);
});
