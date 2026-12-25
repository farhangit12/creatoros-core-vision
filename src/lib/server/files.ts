import { createServerFn } from "@tanstack/react-start";
import { UserError } from "@/lib/errors";
import { MAX_LIST_ROWS } from "@/lib/server/list-limit";
import { parsePage, type PageInput } from "@/lib/server/page-input";
import { requireUserId } from "@/lib/server/require-user";
import { planOf } from "@/lib/credits";
import { getOrInitCreditAccount } from "@/lib/server/credits";
import { assertStorageSpace } from "@/lib/server/free-limits";
import { logger } from "@/lib/server/logger";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { files, fileTypeValues, projectActivity, projects } from "@/db/schema";
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  classifyMimeType,
  formatFileSize,
  maxFileSize,
} from "@/lib/files";
import {
  createUploadSignature,
  isUploadIn,
  uploadFolder,
  deleteFromCloudinary,
  getStoredBytes,
  type UploadSignature,
} from "./files-storage";

export type FileRecord = typeof files.$inferSelect;

function assertRow<T>(row: T | undefined, message: string): T {
  if (!row) {
    throw new Error(message);
  }
  return row;
}

async function loadOwnedFile(userId: string, fileId: string): Promise<FileRecord> {
  const [file] = await db
    .select()
    .from(files)
    .where(and(eq(files.id, fileId), eq(files.userId, userId)));
  if (!file) {
    throw new UserError("File not found.");
  }
  return file;
}

export const listFiles = createServerFn({ method: "GET" })
  .validator((input: PageInput) => parsePage(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    return db
      .select()
      .from(files)
      .where(eq(files.userId, userId))
      .orderBy(desc(files.createdAt), files.id)
      .limit(MAX_LIST_ROWS)
      .offset(data.offset);
  });

export const getStorageUse = createServerFn({ method: "GET" }).handler(async () =>
  readStorageUse(await requireUserId()),
);

async function readStorageUse(userId: string): Promise<{ used: number; limit: number }> {
  const [[row], account] = await Promise.all([
    db
      .select({ bytes: sql<number>`COALESCE(SUM(${files.size}), 0)::float8` })
      .from(files)
      .where(eq(files.userId, userId)),
    getOrInitCreditAccount(userId),
  ]);
  return { used: Number(row?.bytes ?? 0), limit: planOf(account.planId).storageBytes };
}

/** Existing files are always kept; only new ones are refused. */
async function assertPlanStorage(userId: string, newBytes: number): Promise<void> {
  const { used, limit } = await readStorageUse(userId);
  if (used + newBytes <= limit) return;
  throw new UserError(
    `Not enough room: your plan stores ${formatFileSize(limit)} and you use ${formatFileSize(used)}. Delete files you don't need and try again.`,
  );
}

const uploadSizeSchema = z
  .object({
    size: z.number().int().positive().max(MAX_FILE_SIZE_BYTES),
    mimeType: z.string().min(1).max(120),
  })
  .strict();

function assertFileSize(size: number, mimeType: string): void {
  const max = maxFileSize(mimeType);
  if (size > max) throw new UserError(`That file is larger than the ${formatFileSize(max)} limit.`);
}

/** The size the browser reported is only used when our storage can't be asked right now. */
async function realSize(storageKey: string, resourceType: string, reported: number) {
  let bytes: number | null;
  try {
    bytes = await getStoredBytes(storageKey, resourceType);
  } catch (error) {
    logger.warn("Upload size check failed", {
      reason: error instanceof Error ? error.message : "unknown",
    });
    return reported;
  }
  if (bytes === null)
    throw new UserError("That upload couldn't be verified. Try uploading the file again.");
  return bytes;
}

/**
 * Issues a short-lived, folder-scoped Cloudinary upload signature for the
 * current user. The browser uploads directly to Cloudinary with this --
 * CLOUDINARY_API_SECRET is never sent to the client.
 */
export const getUploadSignature = createServerFn({ method: "POST" })
  .validator((input: unknown) => uploadSizeSchema.parse(input))
  .handler(async ({ data }): Promise<UploadSignature> => {
    const userId = await requireUserId();
    if (!classifyMimeType(data.mimeType))
      throw new UserError(`Unsupported file type: ${data.mimeType}`);
    assertFileSize(data.size, data.mimeType);
    await assertStorageSpace("files");
    await assertPlanStorage(userId, data.size);
    return createUploadSignature(uploadFolder("files", userId), data.mimeType);
  });

const createFileSchema = z
  .object({
    name: z.string().trim().min(1).max(300),
    mimeType: z.string().trim().min(1).max(120),
    size: z.number().int().positive().max(MAX_FILE_SIZE_BYTES),
    url: z.string().trim().url().max(1000),
    storageKey: z.string().trim().min(1).max(300),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    projectId: z.string().min(1).optional(),
  })
  .strict();

/** Persists the metadata for a file the browser already uploaded directly to Cloudinary. */
export const createFileRecord = createServerFn({ method: "POST" })
  .validator((input: unknown) => createFileSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const classification = classifyMimeType(data.mimeType);
    if (!classification) {
      throw new UserError(`Unsupported file type: ${data.mimeType}`);
    }
    // The browser reports the URL and key, so both must point at this user's own upload -- otherwise
    // deleting the record would delete someone else's asset.
    const folder = uploadFolder("files", userId);
    if (
      !isUploadIn(folder, data.url) ||
      !data.storageKey.startsWith(`${folder}/`) ||
      !data.url.includes(`/${data.storageKey}`)
    ) {
      throw new UserError("That upload couldn't be verified. Try uploading the file again.");
    }
    // Cloudinary files each upload under the type it detected, so a mismatch means the content isn't
    // what the browser-reported MIME type claims.
    const detectedType = new URL(data.url).pathname.split("/")[2];
    if (detectedType !== classification.resourceType) {
      throw new UserError("That file's content doesn't match its type.");
    }
    const size = await realSize(data.storageKey, classification.resourceType, data.size);
    // Checked again here: several uploads can start before the first one is counted.
    try {
      assertFileSize(size, data.mimeType);
      await assertPlanStorage(userId, size);
    } catch (error) {
      await deleteFromCloudinary(data.storageKey, classification.resourceType).catch(
        (deleteError: unknown) =>
          logger.error("Refused upload was not deleted", { userId }, deleteError),
      );
      throw error;
    }
    if (data.projectId) {
      const [project] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, data.projectId), eq(projects.userId, userId)));
      if (!project) {
        throw new UserError("Project not found.");
      }
    }
    const [created] = await db
      .insert(files)
      .values({
        id: crypto.randomUUID(),
        userId,
        projectId: data.projectId ?? null,
        name: data.name,
        mimeType: data.mimeType,
        fileType: classification.fileType,
        size,
        url: data.url,
        storageKey: data.storageKey,
        resourceType: classification.resourceType,
        width: data.width ?? null,
        height: data.height ?? null,
      })
      .returning();
    const file = assertRow(created, "Failed to save file.");
    if (data.projectId) {
      await db.insert(projectActivity).values({
        id: crypto.randomUUID(),
        projectId: data.projectId,
        userId,
        action: "File uploaded",
        detail: data.name,
      });
    }
    return file;
  });

const fileIdSchema = z.object({ id: z.string().min(1) }).strict();

const renameFileSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(1, "Name is required.").max(300),
  })
  .strict();

export const renameFile = createServerFn({ method: "POST" })
  .validator((input: unknown) => renameFileSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await loadOwnedFile(userId, data.id);
    const [updated] = await db
      .update(files)
      .set({ name: data.name, updatedAt: new Date() })
      .where(and(eq(files.id, data.id), eq(files.userId, userId)))
      .returning();
    return assertRow(updated, "Failed to rename file.");
  });

export const toggleFileFavourite = createServerFn({ method: "POST" })
  .validator((input: unknown) => fileIdSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const existing = await loadOwnedFile(userId, data.id);
    const [updated] = await db
      .update(files)
      .set({ favourite: !existing.favourite, updatedAt: new Date() })
      .where(and(eq(files.id, data.id), eq(files.userId, userId)))
      .returning();
    return assertRow(updated, "Failed to update file.");
  });

export const deleteFile = createServerFn({ method: "POST" })
  .validator((input: unknown) => fileIdSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const file = await loadOwnedFile(userId, data.id);
    await deleteFromCloudinary(file.storageKey, file.resourceType);
    await db.delete(files).where(and(eq(files.id, data.id), eq(files.userId, userId)));
    return { id: data.id };
  });

export { ALLOWED_MIME_TYPES, MAX_FILE_SIZE_BYTES, fileTypeValues };
