import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
vi.mock("@/lib/server/email", () => ({ sendFeedbackEmail: h.sendFeedbackEmail }));

import { db } from "@/db";
import * as s from "@/db/schema";
import {
  chargeCredits,
  checkGlobalImageCapacity,
  getOrInitCreditAccount,
  withCredits,
} from "./credits";
import { submitFeedback } from "./feedback";
import { createFileRecord, deleteFile, renameFile } from "./files";
import { createMemoryForUser, updateMemory } from "./knowledge";
import { linkFileToProject, listProjectActivity, unlinkFileFromProject } from "./project-content";
import { deleteProject, getProject, updateProject } from "./projects";
import { getUserSettings, updateUserAvatar } from "./settings";

process.env["CLOUDINARY_CLOUD_NAME"] = "democloud";

let owner = "";
let attacker = "";
const id = () => crypto.randomUUID();

async function addUser() {
  const userId = id();
  await db
    .insert(s.user)
    .values({ id: userId, name: "T", email: `${userId}@example.test`, updatedAt: new Date() });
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

describe("credits and limits", () => {
  it("resets a due account once, even with concurrent requests", async () => {
    await db
      .insert(s.userCredits)
      .values({ userId: owner, balance: 3, renewsAt: new Date(Date.now() - 1000) });
    const accounts = await Promise.all([1, 2, 3, 4].map(() => getOrInitCreditAccount(owner)));
    expect(accounts.map((a) => a.balance)).toEqual([150, 150, 150, 150]);
    const resets = await db
      .select()
      .from(s.creditLedger)
      .where(and(eq(s.creditLedger.userId, owner), eq(s.creditLedger.reason, "monthly_reset")));
    expect(resets).toHaveLength(1);
  });

  const account = (balance: number, planId: "free" | "scale" = "free") =>
    db
      .insert(s.userCredits)
      .values({ userId: owner, planId, balance, renewsAt: new Date(Date.now() + 1e9) });
  const ledger = () => db.select().from(s.creditLedger).where(eq(s.creditLedger.userId, owner));

  async function generation() {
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
    return { generation: { id: generationId } };
  }

  it("parallel requests only start work the balance covers", async () => {
    await account(10);
    const work = vi.fn(generation);
    const results = await Promise.allSettled([1, 2, 3, 4].map(() => withCredits(owner, 4, work)));
    expect(work).toHaveBeenCalledTimes(2);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    expect((await getOrInitCreditAccount(owner)).balance).toBe(2);
    expect((await ledger()).every((row) => row.generationId !== null)).toBe(true);
  });

  it("gives the credits back when the work fails", async () => {
    await account(10);
    await expect(
      withCredits(owner, 4, () => Promise.reject(new Error("model down"))),
    ).rejects.toThrow("model down");
    expect((await getOrInitCreditAccount(owner)).balance).toBe(10);
    expect((await ledger()).map((row) => row.delta).sort()).toEqual([-4, 4]);
  });

  it("holds the Scale daily cap under parallel requests, without counting refunds", async () => {
    await account(0, "scale");
    await expect(withCredits(owner, 400, () => Promise.reject(new Error("x")))).rejects.toThrow(
      "x",
    );
    const charge = () => chargeCredits({ userId: owner, cost: 200, reason: "ai_generation" });
    const results = await Promise.allSettled([1, 2, 3, 4].map(charge));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
  });

  it("creates settings once when two pages load together", async () => {
    h.userId = owner;
    const rows = await Promise.all([1, 2, 3].map(() => getUserSettings()));
    expect(new Set(rows.map((r) => r.userId))).toEqual(new Set([owner]));
  });

  it("stops image generation when the shared free quota is nearly used", async () => {
    const add = (costMicros: number) =>
      db.insert(s.aiGenerations).values({
        id: id(),
        userId: owner,
        feature: "image-studio",
        operation: "image.generate",
        provider: "cloudflare",
        model: "m",
        status: "completed",
        costMicros,
      });
    await add(90_000);
    await checkGlobalImageCapacity();
    await add(9_000);
    await expect(checkGlobalImageCapacity()).rejects.toThrow("shared image-generation capacity");
  });

  it("limits feedback emails per user per day", async () => {
    h.userId = owner;
    for (let i = 0; i < 5; i++) await submitFeedback({ data: { message: "hi" } });
    await expect(submitFeedback({ data: { message: "hi" } })).rejects.toThrow("tomorrow");
    expect(h.sendFeedbackEmail).toHaveBeenCalledTimes(5);
  });
});
