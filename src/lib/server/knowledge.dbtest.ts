import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ userId: "", text: vi.fn(), embed: vi.fn() }));
vi.mock("@/lib/server/require-user", () => ({ requireUserId: async () => h.userId }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate = (input: unknown) => input;
    const builder = {
      validator: (fn: typeof validate) => ((validate = fn), builder),
      handler: (fn: (ctx: { data: unknown }) => unknown) => async (opts?: { data: unknown }) =>
        fn({ data: validate(opts?.data) }),
    };
    return builder;
  },
}));
vi.mock("@/lib/server/polar-sync", () => ({ syncPolarSubscriptionState: vi.fn() }));
vi.mock("@/lib/server/email", () => ({ sendLimitWarningEmail: vi.fn() }));
vi.mock("@/lib/server/rate-limit", () => ({ enforceAiRateLimit: vi.fn() }));
vi.mock("@/lib/server/ai/chat-attachments", () => ({ extractPlainText: h.text }));
vi.mock("@/lib/ai/embeddings", () => ({ getEmbedder: () => ({ embed: h.embed }) }));

import { db } from "@/db";
import * as s from "@/db/schema";
import { getOrInitCreditAccount } from "./credits";
import { cosineSimilarity } from "@/lib/ds/top-k";
import { deleteMemory, indexFileAction, retrieveContext } from "./knowledge";

const fileId = "file-knowledge-test";
beforeEach(async () => {
  h.userId = `knowledge-${crypto.randomUUID()}`;
  h.embed.mockReset().mockImplementation(async (texts: string[]) => texts.map(() => [0.1]));
  await db
    .insert(s.user)
    .values({ id: h.userId, name: "T", email: `${h.userId}@example.test`, updatedAt: new Date() });
  await db.insert(s.files).values({
    id: fileId,
    userId: h.userId,
    name: "a.txt",
    mimeType: "text/plain",
    fileType: "document",
    size: 1,
    url: "https://x.test/a.txt",
    storageKey: "a",
    resourceType: "raw",
  });
});
afterEach(async () => {
  await db.delete(s.user).where(eq(s.user.id, h.userId));
});

const index = () => indexFileAction({ data: { fileId } });
const balance = async () => (await getOrInitCreditAccount(h.userId)).balance;

it("charges for indexing by length and gives it back when indexing fails", async () => {
  h.text.mockResolvedValue("word ".repeat(6_000)); // 30,000 characters
  expect(await index()).toMatchObject({ credits: 3 });
  expect(await balance()).toBe(197);
  h.embed.mockRejectedValue(new Error("down"));
  await expect(index()).rejects.toThrow("down");
  expect(await balance()).toBe(197);
  h.text.mockResolvedValue("  ");
  await expect(index()).rejects.toThrow("no readable text");
  expect(await balance()).toBe(197);
});

it("finds the closest saved text of this person only, with the same score as the evaluations", async () => {
  // Nothing saved yet: no embedding call at all.
  expect(await retrieveContext(h.userId, "q")).toEqual([]);
  expect(h.embed).not.toHaveBeenCalled();

  const stranger = `knowledge-${crypto.randomUUID()}`;
  await db
    .insert(s.user)
    .values({ id: stranger, name: "T", email: `${stranger}@example.test`, updatedAt: new Date() });
  const query = [0.2, -0.4, 0.9];
  const vectors = {
    close: [0.1, -0.5, 0.8],
    far: [0.9, 0.3, 0.2],
    opposite: [-0.2, 0.4, -0.9],
    oldModel: [0.2, -0.4],
    empty: [0, 0, 0],
  };
  await db.insert(s.documentChunk).values(
    Object.entries(vectors).map(([content, embedding], chunkIndex) => ({
      id: crypto.randomUUID(),
      userId: h.userId,
      fileId,
      chunkIndex,
      content,
      embedding,
    })),
  );
  const memoryId = crypto.randomUUID();
  await db.insert(s.aiMemory).values([
    { id: memoryId, userId: h.userId, content: "memory", embedding: query },
    { id: crypto.randomUUID(), userId: stranger, content: "not yours", embedding: query },
  ]);
  h.embed.mockResolvedValue([query]);

  const hits = await retrieveContext(h.userId, "q");
  expect(hits.map((hit) => hit.content)).toEqual(["memory", "close", "far"]);
  expect(hits[1]!.score).toBeCloseTo(cosineSimilarity(vectors.close, query), 10);

  // A deleted memory is gone from the search and its text from the database.
  await deleteMemory({ data: { id: memoryId } });
  expect((await retrieveContext(h.userId, "q")).map((hit) => hit.content)).toEqual([
    "close",
    "far",
  ]);
  const [row] = await db.select().from(s.aiMemory).where(eq(s.aiMemory.id, memoryId));
  expect(row).toMatchObject({ content: "", embedding: null });
  await db.delete(s.user).where(eq(s.user.id, stranger));
});
