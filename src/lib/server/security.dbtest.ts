import { createHash } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ userId: "", sendFeedbackEmail: vi.fn() }));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: async () =>
        h.userId ? { user: { id: h.userId, name: "T", email: "t@example.test" } } : null,
    },
  },
}));
// Runs the real validator and handler; only the network layer in between is left out.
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
  getRequest: () => new Request("https://app.test/"),
}));
vi.mock("@/lib/server/polar-sync", () => ({ syncPolarSubscriptionState: vi.fn() }));
vi.mock("@/lib/server/email", () => ({
  sendFeedbackEmail: h.sendFeedbackEmail,
  sendLimitWarningEmail: vi.fn(),
}));

import { db } from "@/db";
import * as s from "@/db/schema";
import {
  assertImageCapacity,
  getCreditBalance,
  getOrInitCreditAccount,
  withCredits,
} from "./credits";
import type { PlanId } from "@/lib/credits";
import { saveAgeAnswer } from "./age-answer";
import { deleteGeneration } from "./ai/ai-usage";
import { getChatAttachmentUploadSignature } from "./ai/chat";
import { getAnalytics } from "./analytics";
import { clearStudioCreations, listStudioCreations } from "./ai/history";
import { createImageVariationAction } from "./ai/image-studio";
import { generateThumbnailAction } from "./ai/thumbnail-studio";
import { submitFeedback } from "./feedback";
import {
  createFileRecord,
  getStorageUse,
  getUploadSignature,
  deleteFile,
  renameFile,
} from "./files";
import { createMemoryForUser, updateMemory } from "./knowledge";
import { linkFileToProject, listProjectActivity, unlinkFileFromProject } from "./project-content";
import { createProject, deleteProject, getProject, listProjects, updateProject } from "./projects";
import { handlePicture } from "./picture";
import { getUserSettings, updateUserAvatar } from "./settings";
import { NO_PERSONALIZATION } from "@/lib/personalization";
import { getPersonalization, updatePersonalization } from "@/lib/server/personalization";

process.env["CLOUDINARY_CLOUD_NAME"] = "democloud";
process.env["CLOUDINARY_API_KEY"] = "test";
process.env["CLOUDINARY_API_SECRET"] = "test";

let owner = "";
let attacker = "";
const id = () => crypto.randomUUID();

async function addUser() {
  const userId = id();
  await db
    .insert(s.user)
    .values({ id: userId, name: "T", email: `${userId}@example.test`, updatedAt: new Date() });
  await saveAgeAnswer(userId, "ok");
  return userId;
}

async function addProject(userId: string) {
  const projectId = id();
  await db.insert(s.projects).values({ id: projectId, userId, name: "P" });
  return projectId;
}

async function addFile(userId: string, projectId: string | null = null) {
  const fileId = id();
  await db.insert(s.files).values({
    id: fileId,
    userId,
    projectId,
    name: "a.pdf",
    mimeType: "application/pdf",
    fileType: "document",
    size: 1,
    url: "https://x.test/a.pdf",
    storageKey: "k",
    resourceType: "raw",
  });
  return fileId;
}

const activity = (projectId: string) =>
  db.select().from(s.projectActivity).where(eq(s.projectActivity.projectId, projectId));

beforeEach(async () => {
  owner = await addUser();
  attacker = await addUser();
});
// Their AI use would count against the shared daily allowance in other test files.
afterEach(async () => {
  await db.delete(s.user).where(inArray(s.user.id, [owner, attacker]));
  await db.delete(s.auditLog).where(eq(s.auditLog.event, "ai_use_deleted"));
});

describe("another user's data", () => {
  it("projects and files answer as if they don't exist, and are unchanged", async () => {
    const projectId = await addProject(owner);
    const fileId = await addFile(owner);
    h.userId = attacker;
    await expect(getProject({ data: { id: projectId } })).rejects.toThrow("Project not found.");
    await expect(updateProject({ data: { id: projectId, name: "x" } })).rejects.toThrow(
      "Project not found.",
    );
    await expect(deleteProject({ data: { id: projectId } })).rejects.toThrow("Project not found.");
    await expect(renameFile({ data: { id: fileId, name: "x" } })).rejects.toThrow(
      "File not found.",
    );
    await expect(deleteFile({ data: { id: fileId } })).rejects.toThrow("File not found.");
    const [project] = await db.select().from(s.projects).where(eq(s.projects.id, projectId));
    expect(project?.name).toBe("P");
  });

  it("only the owner can edit a memory", async () => {
    const { id: memoryId } = await createMemoryForUser(owner, "Casual tone");
    const edit = (content: string) => updateMemory({ data: { id: memoryId, content } });
    const read = async () =>
      (await db.select().from(s.aiMemory).where(eq(s.aiMemory.id, memoryId)))[0];
    h.userId = attacker;
    await expect(edit("hacked")).rejects.toThrow("Memory not found.");
    expect((await read())?.content).toBe("Casual tone");
    h.userId = owner;
    const before = (await read())?.embedding;
    await edit("Formal voice");
    expect((await read())?.content).toBe("Formal voice");
    expect((await read())?.embedding).not.toEqual(before);
    h.userId = "";
    await expect(edit("signed out")).rejects.toThrow();
  });

  it("can't write into or read another user's project activity", async () => {
    const victimProject = await addProject(owner);
    const ownFile = await addFile(attacker);
    h.userId = attacker;
    await expect(
      unlinkFileFromProject({ data: { fileId: ownFile, projectId: victimProject } }),
    ).rejects.toThrow("Project not found.");
    await expect(listProjectActivity({ data: { projectId: victimProject } })).rejects.toThrow(
      "Project not found.",
    );
    expect(await activity(victimProject)).toHaveLength(0);
  });

  it("can't link another user's file, and logs no activity for it", async () => {
    const victimFile = await addFile(owner);
    const ownProject = await addProject(attacker);
    h.userId = attacker;
    await expect(
      linkFileToProject({ data: { fileId: victimFile, projectId: ownProject } }),
    ).rejects.toThrow("File not found.");
    expect(await activity(ownProject)).toHaveLength(0);
  });

  it("linking and unlinking your own file still works", async () => {
    const projectId = await addProject(owner);
    const fileId = await addFile(owner);
    h.userId = owner;
    await linkFileToProject({ data: { fileId, projectId } });
    await unlinkFileFromProject({ data: { fileId, projectId } });
    expect((await activity(projectId)).map((a) => a.action).sort()).toEqual([
      "File linked",
      "File unlinked",
    ]);
  });

  it("signed-out callers are refused", async () => {
    h.userId = "";
    await expect(getProject({ data: { id: "x" } })).rejects.toThrow("Not authenticated.");
  });
});

describe("uploads", () => {
  const record = (userId: string, type = "raw", mimeType = "application/pdf") => ({
    name: "a.pdf",
    mimeType,
    size: 10,
    url: `https://res.cloudinary.com/democloud/${type}/upload/v1/creatoros-files/${userId}/abc.pdf`,
    storageKey:
      type === "raw" ? `creatoros-files/${userId}/abc.pdf` : `creatoros-files/${userId}/abc`,
  });

  it("rejects a record that points at someone else's upload", async () => {
    h.userId = attacker;
    await expect(createFileRecord({ data: record(owner) })).rejects.toThrow("couldn't be verified");
    await expect(
      createFileRecord({ data: { ...record(attacker), storageKey: record(owner).storageKey } }),
    ).rejects.toThrow("couldn't be verified");
    const url = `https://res.cloudinary.com/democloud/image/upload/v1/creatoros-avatars/${owner}/a.jpg`;
    await expect(
      updateUserAvatar({ data: { url, mimeType: "image/jpeg", size: 10 } }),
    ).rejects.toThrow("couldn't be verified");
  });

  it("rejects content that isn't its claimed type, and accepts a real upload", async () => {
    h.userId = owner;
    await expect(createFileRecord({ data: record(owner, "raw", "image/png") })).rejects.toThrow(
      "doesn't match",
    );
    expect((await createFileRecord({ data: record(owner, "image", "image/png") })).userId).toBe(
      owner,
    );
  });
});

describe("file storage per plan", () => {
  it("counts only your own files and refuses what doesn't fit", async () => {
    const big = 95 * 1024 ** 2;
    await db
      .update(s.files)
      .set({ size: big })
      .where(eq(s.files.id, await addFile(attacker)));
    h.userId = owner;
    expect(await getStorageUse()).toEqual({ used: 0, limit: 100 * 1024 ** 2 });
    await expect(
      getUploadSignature({ data: { size: 10 * 1024 ** 2, mimeType: "image/png" } }),
    ).resolves.toBeTruthy();
    h.userId = attacker;
    await expect(
      getUploadSignature({ data: { size: 10 * 1024 ** 2, mimeType: "image/png" } }),
    ).rejects.toThrow("Not enough room");
    await expect(
      getUploadSignature({ data: { size: 1024, mimeType: "image/png" } }),
    ).resolves.toBeTruthy();
    h.userId = "";
    await expect(getUploadSignature({ data: { size: 1, mimeType: "image/png" } })).rejects.toThrow(
      "Not authenticated.",
    );
  });
});

describe("upload names", () => {
  it("puts every upload in its owner's folder and keeps a document's ending", async () => {
    h.userId = owner;
    const pdf = await getUploadSignature({ data: { size: 1, mimeType: "application/pdf" } });
    expect(pdf.publicId).toMatch(new RegExp(`^creatoros-files/${owner}/[0-9a-f-]{36}\\.pdf$`));
    const { signature, timestamp, publicId } = pdf;
    const signed = createHash("sha1")
      .update(`public_id=${publicId}&timestamp=${timestamp}test`)
      .digest("hex");
    expect(signature).toBe(signed);
    // Free accounts can attach files in chat too.
    const note = await getChatAttachmentUploadSignature({ data: { mimeType: "text/plain" } });
    expect(note.publicId).toMatch(new RegExp(`^creatoros-chat-attachments/${owner}/.+\\.txt$`));
  });
});

describe("analytics", () => {
  const made = (userId: string, feature: string, daysAgo: number, status = "completed") =>
    db.insert(s.aiGenerations).values({
      id: id(),
      userId,
      feature,
      operation: "x",
      provider: "p",
      model: "m",
      status,
      input: { topic: `${feature} ${daysAgo}` },
      createdAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000),
    });

  it("counts only your own finished work, per day and tool, against the period before", async () => {
    await addProject(owner);
    await addProject(attacker);
    await made(owner, "chat", 0);
    await made(owner, "script-studio", 2);
    await made(owner, "script-studio", 2);
    await made(owner, "script-studio", 2, "failed");
    await made(owner, "chat", 9);
    await made(attacker, "chat", 0);
    await db.insert(s.creditLedger).values(
      [-10, 4].map((delta) => ({
        id: id(),
        userId: owner,
        delta,
        reason: delta < 0 ? "ai_generation" : "ai_generation_refund",
        balanceAfter: 0,
      })),
    );
    h.userId = owner;
    const week = await getAnalytics({ data: { days: 7 } });
    expect(week.days).toHaveLength(7);
    expect(week.days[6]!.count).toBe(1);
    expect(week.days[4]!.count).toBe(2);
    expect(week.tools).toEqual([
      { feature: "script-studio", count: 2 },
      { feature: "chat", count: 1 },
    ]);
    expect(week).toMatchObject({ made: 3, madeBefore: 1, creditsUsed: 6, projects: 1 });
    expect(week.recentWork).toHaveLength(5);
    expect(week.recentWork[0]!.title).toBe("chat 0");
    h.userId = "";
    await expect(getAnalytics({ data: { days: 7 } })).rejects.toThrow("Not authenticated.");
  });
});

describe("credits and limits", () => {
  it("resets a due account once, even with concurrent requests", async () => {
    await db
      .insert(s.userCredits)
      .values({ userId: owner, balance: 3, renewsAt: new Date(Date.now() - 1000) });
    const accounts = await Promise.all([1, 2, 3, 4].map(() => getOrInitCreditAccount(owner)));
    expect(accounts.map((a) => a.balance)).toEqual([200, 200, 200, 200]);
    const resets = await db
      .select()
      .from(s.creditLedger)
      .where(and(eq(s.creditLedger.userId, owner), eq(s.creditLedger.reason, "monthly_reset")));
    expect(resets).toHaveLength(1);
  });

  const account = (balance: number, planId: PlanId = "free") =>
    db
      .insert(s.userCredits)
      .values({ userId: owner, planId, balance, renewsAt: new Date(Date.now() + 1e9) });
  const ledger = () => db.select().from(s.creditLedger).where(eq(s.creditLedger.userId, owner));

  const exactly = (credits: number) => ({ typical: credits, max: credits });

  async function generation(totalTokens?: number) {
    const generationId = id();
    await db.insert(s.aiGenerations).values({
      id: generationId,
      userId: owner,
      feature: "chat",
      operation: "chat",
      provider: "p",
      model: "m",
      status: "completed",
    });
    const usage = totalTokens
      ? { promptTokens: 0, completionTokens: totalTokens, totalTokens }
      : null;
    return { generation: { id: generationId, usage } };
  }

  it("parallel requests only start work the balance covers", async () => {
    await account(10);
    const work = vi.fn(() => generation());
    const results = await Promise.allSettled(
      [1, 2, 3, 4].map(() => withCredits(owner, exactly(4), work)),
    );
    expect(work).toHaveBeenCalledTimes(2);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    expect((await getOrInitCreditAccount(owner)).balance).toBe(2);
    expect((await ledger()).every((row) => row.generationId !== null)).toBe(true);
  });

  it("gives the credits back when the work fails", async () => {
    await account(10);
    await expect(
      withCredits(owner, exactly(4), () => Promise.reject(new Error("model down"))),
    ).rejects.toThrow("model down");
    expect((await getOrInitCreditAccount(owner)).balance).toBe(10);
    expect((await ledger()).map((row) => row.delta).sort()).toEqual([-4, 4]);
  });

  it("holds the highest price, then keeps only what was used", async () => {
    await account(20);
    const held: number[] = [];
    await withCredits(owner, { typical: 2, max: 10 }, async () => {
      held.push((await getOrInitCreditAccount(owner)).balance);
      return generation(2_300);
    });
    expect(held).toEqual([10]);
    expect((await getOrInitCreditAccount(owner)).balance).toBe(17);
    h.userId = owner;
    expect(await getCreditBalance()).toMatchObject({ spentToday: 3, available: 17 });
  });

  it("lets people use their last credits, never charges more than was held or goes below zero", async () => {
    await account(3);
    await withCredits(owner, { typical: 2, max: 10 }, () => generation(9_000));
    expect((await getOrInitCreditAccount(owner)).balance).toBe(0);
    await expect(withCredits(owner, { typical: 2, max: 10 }, generation)).rejects.toThrow(
      "Not enough credits",
    );
  });

  it("holds each plan's daily share under parallel requests, without counting failed work", async () => {
    await account(1000, "pro");
    await expect(
      withCredits(owner, exactly(150), () => Promise.reject(new Error("x"))),
    ).rejects.toThrow("x");
    const results = await Promise.allSettled(
      [1, 2, 3, 4].map(() => withCredits(owner, exactly(100), () => generation(100_000))),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    await expect(withCredits(owner, exactly(1), generation)).rejects.toThrow("for today");
  });

  it("lets Scale work with an empty balance, up to its daily fair use", async () => {
    await account(0, "scale");
    h.userId = owner;
    await withCredits(owner, { typical: 2, max: 10 }, () => generation(3_000));
    expect(await getCreditBalance()).toMatchObject({ balance: 0, spentToday: 3, available: 997 });
    const results = await Promise.allSettled(
      [1, 2, 3].map(() => withCredits(owner, exactly(400), () => generation(400_000))),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    expect(await getCreditBalance()).toMatchObject({ balance: 0, available: 197 });
  });

  it("creates settings once when two pages load together", async () => {
    h.userId = owner;
    const rows = await Promise.all([1, 2, 3].map(() => getUserSettings()));
    expect(new Set(rows.map((r) => r.userId))).toEqual(new Set([owner]));
  });

  it("pauses Free before Pro before Scale as the shared daily allowance runs out", async () => {
    const use = (values: { provider: string; costMicros?: number; totalTokens?: number }) =>
      db.insert(s.aiGenerations).values({
        id: id(),
        userId: attacker,
        feature: "image-studio",
        operation: "x",
        model: "m",
        status: "completed",
        ...values,
      });
    // 60%, then 75%, 92% and 96% of the image allowance (99,000).
    await use({ provider: "cloudflare", costMicros: 59_400 });
    await assertImageCapacity("free");
    await use({ provider: "cloudflare", costMicros: 14_850 });
    await expect(assertImageCapacity("free")).rejects.toThrow("image allowance");
    await assertImageCapacity("pro");
    await use({ provider: "cloudflare", costMicros: 16_830 });
    await expect(assertImageCapacity("pro")).rejects.toThrow("image allowance");
    await assertImageCapacity("scale");
    await use({ provider: "cloudflare", costMicros: 3_960 });
    await expect(assertImageCapacity("scale")).rejects.toThrow("image allowance");

    // Text has its own allowance, and a refusal charges nothing.
    await account(20);
    await withCredits(owner, exactly(1), generation);
    await use({ provider: "groq", totalTokens: 300_000 });
    const work = vi.fn(() => generation());
    await expect(withCredits(owner, exactly(1), work)).rejects.toThrow("writing allowance");
    expect(work).not.toHaveBeenCalled();
    expect((await getOrInitCreditAccount(owner)).balance).toBe(19);
  });

  it("deleted creations still count toward the shared allowance, only once, without naming the user", async () => {
    const day = 400_000;
    const add = async (operation: string, totalTokens: number) => {
      const generationId = id();
      await db.insert(s.aiGenerations).values({
        id: generationId,
        userId: owner,
        feature: "script-studio",
        operation,
        provider: "groq",
        model: "test",
        status: "completed",
        totalTokens,
      });
      return generationId;
    };
    await db.update(s.userCredits).set({ balance: 100 }).where(eq(s.userCredits.userId, owner));
    const [big, small] = [
      await add("script.generate", day * 0.5),
      await add("script.rewrite", day * 0.3),
    ];
    h.userId = owner;
    await expect(withCredits(owner, exactly(1), generation)).rejects.toThrow("shared by everyone");
    await deleteGeneration({ data: { generationId: small } });
    await clearStudioCreations({
      data: { feature: "script-studio", operations: ["script.generate"] },
    });
    const left = await listStudioCreations({
      data: { feature: "script-studio", operations: ["script.generate", "script.rewrite"] },
    });
    expect(left.map((g) => g.id)).not.toContain(big);
    await expect(withCredits(owner, exactly(1), generation)).rejects.toThrow("shared by everyone");

    const kept = await db.select().from(s.auditLog).where(eq(s.auditLog.event, "ai_use_deleted"));
    expect(kept.map((row) => row.userId)).toEqual([null, null]);
    expect(kept.map((row) => row.metadata)).toEqual(
      expect.arrayContaining([
        { tokens: day * 0.5, micros: 0 },
        { tokens: day * 0.3, micros: 0 },
      ]),
    );
    // Pro pauses later than 80%, so nothing was counted twice.
    await db.update(s.userCredits).set({ planId: "pro" }).where(eq(s.userCredits.userId, owner));
    await expect(withCredits(owner, exactly(1), generation)).resolves.toBeDefined();
  });

  it("checks how many pictures a plan may make at once, for variations too", async () => {
    await account(200);
    h.userId = owner;
    const generationId = (await generation()).generation.id;
    const assetId = id();
    await db.insert(s.aiAssets).values({
      id: assetId,
      userId: owner,
      generationId,
      assetType: "image",
      url: "https://x.test/a",
    });
    const vary = (count: number) =>
      createImageVariationAction({ data: { sourceAssetId: assetId, aspectRatio: "1:1", count } });
    await expect(vary(3)).rejects.toThrow("up to 2 at a time");
    h.userId = attacker;
    await expect(vary(1)).rejects.toThrow("Source asset not found.");
  });

  it("makes only your own thumbnail draft in full size", async () => {
    await account(200);
    h.userId = owner;
    const generationId = (await generation()).generation.id;
    const assetId = id();
    await db.insert(s.aiAssets).values({
      id: assetId,
      userId: owner,
      generationId,
      assetType: "thumbnail",
      url: "https://x.test/a",
    });
    h.userId = attacker;
    await expect(
      generateThumbnailAction({ data: { topic: "t", aspectRatio: "16:9", fromAssetId: assetId } }),
    ).rejects.toThrow("Source asset not found.");
  });

  it("limits feedback emails per user per day", async () => {
    h.userId = owner;
    for (let i = 0; i < 5; i++) await submitFeedback({ data: { message: "hi" } });
    await expect(submitFeedback({ data: { message: "hi" } })).rejects.toThrow("tomorrow");
    expect(h.sendFeedbackEmail).toHaveBeenCalledTimes(5);
  });
});

describe("paid picture edits", () => {
  const edit = (pictureId: string, change = "") =>
    handlePicture(
      new Request(
        `https://app.test/api/picture?id=${pictureId}&shadows=0&highlights=0&upscale=true&removeBackground=false${change}`,
      ),
    );

  it("need a plan that includes them, and your own picture", async () => {
    const generationId = id();
    const pictureId = id();
    const url = "https://res.cloudinary.com/democloud/image/upload/v1/creatoros-ai/a.jpg";
    await db.insert(s.aiGenerations).values({
      id: generationId,
      userId: owner,
      feature: "image-studio",
      operation: "image.generate",
      provider: "test",
      model: "test",
      status: "completed",
    });
    await db
      .insert(s.aiAssets)
      .values({ id: pictureId, userId: owner, generationId, assetType: "image", url });

    h.userId = owner;
    expect((await edit(pictureId)).status).toBe(403);
    await db.update(s.userCredits).set({ planId: "pro" }).where(eq(s.userCredits.userId, owner));
    const allowed = await edit(pictureId);
    expect(allowed.status).toBe(302);
    expect(allowed.headers.get("Location")).toMatch(/\/upload\/s--.{8}--\/e_upscale\/v1\//);
    expect((await edit(pictureId, "&steps=e_blur")).status).toBe(400);
    expect((await edit(pictureId, "&width=99999")).status).toBe(400);

    h.userId = attacker;
    expect((await edit(pictureId)).status).toBe(404);
    h.userId = "";
    expect((await edit(pictureId)).status).toBe(401);
  });
});

describe("lists and inputs", () => {
  it("lists go on past the first page", async () => {
    await db.insert(s.projects).values(
      Array.from({ length: 1001 }, (_, i) => ({
        id: `${owner}-${String(i).padStart(4, "0")}`,
        userId: owner,
        name: `P${i}`,
        updatedAt: new Date(0), // all the same, so only the second sort key keeps pages apart
      })),
    );
    h.userId = owner;
    const first = await listProjects();
    const second = await listProjects({ data: { offset: 1000 } });
    expect(first).toHaveLength(1000);
    expect(second).toHaveLength(1);
    expect(new Set([...first, ...second].map((p) => p.id)).size).toBe(1001);
    h.userId = attacker;
    expect(await listProjects({ data: { offset: 1000 } })).toEqual([]);
  });

  it("refuses fields it doesn't know", async () => {
    h.userId = owner;
    const data = { name: "Mine", userId: attacker } as { name: string };
    await expect(createProject({ data })).rejects.toThrow(/userId/);
  });

  it("personalisation: each person reads and changes only their own", async () => {
    const mine = { ...NO_PERSONALIZATION, callMe: "Sam", instructions: "Short sentences" };
    h.userId = owner;
    await updatePersonalization({ data: mine });
    await updatePersonalization({ data: { ...mine, callMe: "Sammy" } });
    h.userId = attacker;
    expect(await getPersonalization()).toEqual(NO_PERSONALIZATION);
    await updatePersonalization({ data: { ...NO_PERSONALIZATION, callMe: "Eve" } });
    h.userId = owner;
    expect((await getPersonalization()).callMe).toBe("Sammy");
    const tooLong = { ...mine, instructions: "x".repeat(1001) };
    await expect(updatePersonalization({ data: tooLong })).rejects.toThrow();
  });
});
