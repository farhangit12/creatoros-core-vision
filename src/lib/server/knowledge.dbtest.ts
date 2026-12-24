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
import { indexFileAction } from "./knowledge";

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
