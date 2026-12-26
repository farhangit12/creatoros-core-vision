import { inArray } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: async () => (h.userId ? { user: { id: h.userId } } : null) } },
}));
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
vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => new Request("https://app.test/", { method: "POST" }),
}));
vi.mock("@/lib/server/polar-sync", () => ({ syncPolarSubscriptionState: vi.fn() }));
vi.mock("@/lib/server/email", () => ({ sendLimitWarningEmail: vi.fn() }));

import { db } from "@/db";
import * as s from "@/db/schema";
import { saveAgeAnswer } from "./age-answer";
import { searchMyWork } from "./search";

const id = () => crypto.randomUUID();
let owner = "";
let other = "";
const kinds = async (query: string) =>
  (await searchMyWork({ data: { query } })).map((r) => r.kind).sort();

/** One of everything, each with the word given. */
async function fill(userId: string, word: string) {
  const [chat, file] = [id(), id()];
  await db.insert(s.aiConversations).values({ id: chat, userId, feature: "chat", title: "Plans" });
  await db.insert(s.aiMessages).values([
    { id: id(), conversationId: chat, userId, role: "user", content: `**Tell** me about ${word}` },
    { id: id(), conversationId: chat, userId, role: "assistant", content: `More on ${word}` },
  ]);
  await db.insert(s.aiGenerations).values([
    {
      ...{ id: id(), userId, provider: "groq", model: "m", status: "completed" },
      ...{ feature: "script-studio", operation: "script.generate", input: { topic: "A trip" } },
      output: [
        { key: "a", label: "A", sections: [{ id: "1", label: "Hook", text: `Oh ${word}` }] },
      ],
    },
    {
      ...{ id: id(), userId, provider: "cloudflare", model: "m", status: "completed" },
      ...{ feature: "image-studio", operation: "image.generate", input: { prompt: word } },
    },
  ]);
  await db.insert(s.projects).values({ id: id(), userId, name: "Work", tags: [word] });
  await db.insert(s.files).values({
    ...{ id: file, userId, name: "notes.txt", mimeType: "text/plain", fileType: "document" },
    ...{ size: 1, url: "https://x.test/a", storageKey: "k", resourceType: "raw" },
  });
  await db
    .insert(s.documentChunk)
    .values({ id: id(), userId, fileId: file, chunkIndex: 0, content: word, embedding: [1] });
  await db.insert(s.plannerItems).values({
    ...{ id: id(), userId, title: `Post ${word}`, platform: "youtube", day: 1 },
    scheduledAt: new Date(),
  });
  await db.insert(s.aiMemory).values([
    { id: id(), userId, content: `Likes ${word}` },
    { id: id(), userId, content: `Forgot ${word}`, deletedAt: new Date() },
  ]);
}

beforeEach(async () => {
  [owner, other] = [id(), id()];
  await db.insert(s.user).values(
    [owner, other].map((userId) => ({
      id: userId,
      name: "T",
      email: `${userId}@example.test`,
      updatedAt: new Date(),
    })),
  );
  await Promise.all([owner, other].map((userId) => saveAgeAnswer(userId, "ok")));
  h.userId = owner;
  await fill(owner, "Himalaya");
  await fill(other, "Secretword");
});
afterEach(async () => {
  await db.delete(s.user).where(inArray(s.user.id, [owner, other]));
});

const everything = ["chat", "file", "image", "memory", "planner", "project", "script"];

it("finds every kind of work once, and not a deleted memory", async () => {
  expect(await kinds("himalaya")).toEqual(everything);
});
it("never finds another person's work, not even through a typing slip", async () => {
  expect(await kinds("secretword")).toEqual([]);
  expect(await kinds("secretwrod")).toEqual([]);
});
it("needs a signed-in user", async () => {
  h.userId = "";
  await expect(kinds("himalaya")).rejects.toThrow();
});
it("finds the word that was meant", async () => {
  expect(await kinds("himlaya")).toEqual(everything);
});
it("still knows the word when a long file was added later", async () => {
  const file = id();
  await db.insert(s.files).values({
    ...{ id: file, userId: owner, name: "long.txt", mimeType: "text/plain", fileType: "document" },
    ...{ size: 1, url: "https://x.test/b", storageKey: "k2", resourceType: "raw" },
  });
  await db.insert(s.documentChunk).values(
    Array.from({ length: 1500 }, (_, chunkIndex) => ({
      ...{ id: id(), userId: owner, fileId: file, chunkIndex },
      ...{ content: "other words", embedding: [1] },
    })),
  );
  expect(await kinds("himlaya")).toEqual(everything);
});
it("wants all the words, wherever they stand", async () => {
  expect(await kinds("trip himalaya")).toEqual(["script"]);
  expect(await kinds("himalaya zebra")).toEqual([]);
});
it("puts titles first and shows the words around the hit", async () => {
  const [first, ...rest] = await searchMyWork({ data: { query: "himalaya" } });
  expect(first?.title).toContain("Himalaya");
  expect(rest.find((r) => r.kind === "script")?.snippet).toBe("Oh Himalaya");
});
it("treats signs as text, not as database wildcards", async () => {
  expect(await kinds("%%%")).toEqual([]);
  expect(await kinds("'; drop table projects; --")).toEqual([]);
});
it("refuses a search that is too short, too long or has extra fields", async () => {
  await expect(kinds("a")).rejects.toThrow();
  await expect(kinds("a".repeat(301))).rejects.toThrow();
  await expect(searchMyWork({ data: { query: "ab", userId: other } as never })).rejects.toThrow();
});
