import { inArray } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ userId: "", cloudinary: vi.fn() }));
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
import { deleteAgeAnswer, saveAgeAnswer } from "./age-answer";
import { deleteConversation, runChatTurn } from "./ai/chat";
import { assertOwnReference } from "./ai/generation-records";
import { createFileRecord } from "./files";
import { deleteAllUploads } from "./files-storage";
import { createPlannerItem } from "./planner";
import { requireUserId } from "./require-user";

const CDN = "https://res.cloudinary.com/democloud";
const id = () => crypto.randomUUID();
let owner = "";
let other = "";

beforeEach(async () => {
  vi.stubEnv("CLOUDINARY_CLOUD_NAME", "democloud");
  vi.stubEnv("CLOUDINARY_API_KEY", "k");
  vi.stubEnv("CLOUDINARY_API_SECRET", "s");
  h.cloudinary.mockReset().mockResolvedValue(Response.json({ result: "ok" }));
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => h.cloudinary(url, init));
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
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await db.delete(s.user).where(inArray(s.user.id, [owner, other]));
});

/** Answers like Cloudinary's admin API. */
const storedBytes = (bytes: number | null) =>
  h.cloudinary.mockImplementation(async (url: string) => {
    if (url.includes("/usage")) return Response.json({ credits: { usage: 0, limit: 25 } });
    if (url.includes("/destroy")) return Response.json({ result: "ok" });
    return bytes === null ? new Response(null, { status: 404 }) : Response.json({ bytes });
  });

const upload = (size: number) => {
  const storageKey = `creatoros-files/${owner}/abc`;
  const url = `${CDN}/image/upload/v1/${storageKey}.png`;
  return createFileRecord({
    data: { name: "a.png", mimeType: "image/png", size, url, storageKey },
  });
};

describe("the size of an upload", () => {
  it("is what our storage says, not what the browser says", async () => {
    storedBytes(5_000);
    expect((await upload(1)).size).toBe(5_000);
  });
  it("is refused and removed when it is really too large", async () => {
    storedBytes(11 * 1024 ** 2);
    await expect(upload(1)).rejects.toThrow("larger than the 10 MB limit");
    expect(h.cloudinary.mock.calls.some(([url]) => String(url).endsWith("/image/destroy"))).toBe(
      true,
    );
  });
  it("must exist", async () => {
    storedBytes(null);
    await expect(upload(1)).rejects.toThrow("couldn't be verified");
  });
  it("falls back to the browser's when storage can't be asked", async () => {
    h.cloudinary.mockResolvedValue(new Response(null, { status: 500 }));
    expect((await upload(7)).size).toBe(7);
  });
});

describe("pictures and files named by address", () => {
  it("a chat attachment must be the sender's own", async () => {
    const url = `${CDN}/raw/upload/v1/creatoros-chat-attachments/${other}/a.txt`;
    await expect(
      runChatTurn(owner, {
        content: "read this",
        attachments: [{ url, name: "a.txt", mimeType: "text/plain" }],
      }),
    ).rejects.toThrow("couldn't be verified");
  });

  it("a reference picture must be uploaded or made by the same person", async () => {
    const reference = `${CDN}/image/upload/v1/creatoros-references/${other}/a.jpg`;
    await expect(assertOwnReference(owner, reference)).rejects.toThrow("Upload the reference");
    await expect(assertOwnReference(other, reference)).resolves.toBeUndefined();

    const made = `v1/creatoros-ai-assets/${id()}.jpg`;
    const generationId = id();
    await db.insert(s.aiGenerations).values({
      id: generationId,
      userId: owner,
      feature: "image-studio",
      operation: "image.generate",
      provider: "p",
      model: "m",
    });
    await db.insert(s.aiAssets).values({
      id: id(),
      userId: owner,
      generationId,
      assetType: "image",
      url: `${CDN}/image/upload/${made}`,
    });
    const edited = `${CDN}/image/upload/e_gamma:10/${made}`;
    await expect(assertOwnReference(owner, edited)).resolves.toBeUndefined();
    await expect(assertOwnReference(other, edited)).rejects.toThrow("Upload the reference");
  });

  it("a planner cover must come from our storage", async () => {
    const item = { title: "T", platform: "youtube", day: 1, scheduledAt: new Date() };
    await expect(
      createPlannerItem({ data: { ...item, coverImage: "https://evil.test/pixel.png" } }),
    ).rejects.toThrow("cover image");
    expect((await createPlannerItem({ data: item })).userId).toBe(owner);
  });
});

it("deleting a chat removes its text everywhere and its own attachments", async () => {
  const conversationId = id();
  const mine = `${CDN}/raw/upload/v1/creatoros-chat-attachments/${owner}/a.txt`;
  const theirs = `${CDN}/raw/upload/v1/creatoros-chat-attachments/${other}/b.txt`;
  await db.insert(s.aiConversations).values({ id: conversationId, userId: owner, feature: "chat" });
  await db.insert(s.aiMessages).values({
    id: id(),
    conversationId,
    userId: owner,
    role: "user",
    content: "secret",
    metadata: { attachments: [{ url: mine }, { url: theirs }] },
  });
  const usage = (userId: string, forChat: string | null) => ({
    id: id(),
    userId,
    conversationId: forChat,
    feature: "chat",
    operation: "chat",
    provider: "p",
    model: "m",
    totalTokens: 9,
    input: { messages: ["secret"] },
    output: { content: "secret" },
  });
  await db
    .insert(s.aiGenerations)
    .values([usage(owner, conversationId), usage(owner, null), usage(other, null)]);

  await deleteConversation({ data: { conversationId } });

  const rows = await db
    .select()
    .from(s.aiGenerations)
    .where(inArray(s.aiGenerations.userId, [owner, other]));
  expect(rows.map((r) => r.totalTokens)).toEqual([9, 9, 9]); // The totals stay.
  expect(rows.filter((r) => r.input !== null)).toHaveLength(2); // Other chats are untouched.
  const removed = h.cloudinary.mock.calls
    .filter(([url]) => String(url).endsWith("/destroy"))
    .map(([, init]) => (init.body as FormData).get("public_id"));
  expect(removed).toEqual([`creatoros-chat-attachments/${owner}/a.txt`]);
});

it("deleting an account clears every folder of that person, and only theirs", async () => {
  await deleteAllUploads(owner);
  const prefixes = h.cloudinary.mock.calls.map(([url, init]) => {
    expect(init.method).toBe("DELETE");
    return new URL(url).searchParams.get("prefix");
  });
  expect(new Set(prefixes)).toEqual(
    new Set(
      ["files", "avatars", "chat-attachments", "references"].map((k) => `creatoros-${k}/${owner}/`),
    ),
  );
});

it("lets nobody use the app before the age question, or after being too young", async () => {
  await deleteAgeAnswer(owner);
  await expect(requireUserId()).rejects.toThrow("about your age");
  await saveAgeAnswer(owner, "too-young");
  await expect(requireUserId()).rejects.toThrow("about your age");
});

it("slows down someone who sends changes without pause", async () => {
  for (let i = 0; i < 120; i++) await requireUserId();
  await expect(requireUserId()).rejects.toThrow("a lot of changes");
  h.userId = other;
  await expect(requireUserId()).resolves.toBe(other);
});
