import { createServerFn } from "@tanstack/react-start";
import { UserError } from "@/lib/errors";
import { requireUserId } from "@/lib/server/require-user";
import { assertStorageSpace } from "@/lib/server/free-limits";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { user, userSettings } from "@/db/schema";
import { tones } from "@/lib/creator-data";
import {
  createUploadSignature,
  destroyImageFromCloudinary,
  isUploadIn,
  uploadFolder,
  type UploadSignature,
} from "@/lib/server/files-storage";

export type UserSettingsRecord = typeof userSettings.$inferSelect;

function assertRow<T>(row: T | undefined, message: string): T {
  if (!row) {
    throw new Error(message);
  }
  return row;
}

const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    role: z.string().trim().max(200).optional(),
    website: z.string().trim().max(300).optional(),
    bio: z.string().trim().max(2000).optional(),
  })
  .strict();

const updateSettingsSchema = z
  .object({
    notifyProductUpdates: z.boolean().optional(),
    notifyAiUpdates: z.boolean().optional(),
    notifyCreditWarnings: z.boolean().optional(),
    notifyPlannerReminders: z.boolean().optional(),
    defaultAiTone: z.enum(tones as [string, ...string[]]).optional(),
    keyboardFirstMode: z.boolean().optional(),
    theme: z.enum(["dark", "light", "system"]).optional(),
  })
  .strict();

async function loadOrCreateSettings(userId: string): Promise<UserSettingsRecord> {
  const [existing] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
  if (existing) {
    return existing;
  }
  // Two pages can load settings at once for a new user; the loser of that race rereads the row.
  const [created] = await db
    .insert(userSettings)
    .values({ userId })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  const [row] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
  return assertRow(row, "Failed to initialize settings.");
}

export const getUserProfile = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  const [profile] = await db.select().from(user).where(eq(user.id, userId));
  if (!profile) {
    throw new UserError("Account not found.");
  }
  return profile;
});

export const updateUserProfile = createServerFn({ method: "POST" })
  .validator((input: unknown) => updateProfileSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const [updated] = await db
      .update(user)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(user.id, userId))
      .returning();
    return assertRow(updated, "Failed to update profile.");
  });

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

/**
 * Signs a direct browser-to-Cloudinary upload for the current user's avatar
 * folder, reusing the same signed-upload pattern already used for files,
 * reference images and project files.
 */
export const getAvatarUploadSignature = createServerFn({ method: "POST" }).handler(
  async (): Promise<UploadSignature> => {
    const userId = await requireUserId();
    await assertStorageSpace("files");
    return createUploadSignature(uploadFolder("avatars", userId));
  },
);

const updateAvatarSchema = z
  .object({
    url: z.string().trim().url(),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    size: z.number().int().positive(),
  })
  .strict();

export const updateUserAvatar = createServerFn({ method: "POST" })
  .validator((input: unknown) => updateAvatarSchema.parse(input))
  .handler(async ({ data }) => {
    if (data.size > MAX_AVATAR_BYTES) {
      throw new UserError("Avatar image must be 5MB or smaller.");
    }
    const userId = await requireUserId();
    const folder = uploadFolder("avatars", userId);
    if (!isUploadIn(folder, data.url)) {
      throw new UserError("That upload couldn't be verified. Try uploading the image again.");
    }
    const [current] = await db.select({ image: user.image }).from(user).where(eq(user.id, userId));
    const [updated] = await db
      .update(user)
      .set({ image: data.url, updatedAt: new Date() })
      .where(eq(user.id, userId))
      .returning();
    if (current?.image && current.image !== data.url && isUploadIn(folder, current.image)) {
      await destroyImageFromCloudinary(current.image);
    }
    return assertRow(updated, "Failed to update avatar.");
  });

/**
 * Clears the user's avatar entirely -- e.g. someone who signed up with
 * Google and doesn't want their Google profile picture used here either.
 * Only deletes an image this user uploaded: user.image can also be a Google-hosted picture.
 */
export const removeUserAvatar = createServerFn({ method: "POST" }).handler(async () => {
  const userId = await requireUserId();
  const [current] = await db.select({ image: user.image }).from(user).where(eq(user.id, userId));
  if (current?.image && isUploadIn(uploadFolder("avatars", userId), current.image)) {
    await destroyImageFromCloudinary(current.image);
  }
  const [updated] = await db
    .update(user)
    .set({ image: null, updatedAt: new Date() })
    .where(eq(user.id, userId))
    .returning();
  return assertRow(updated, "Failed to remove avatar.");
});

export const getUserSettings = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  return loadOrCreateSettings(userId);
});

export const updateUserSettings = createServerFn({ method: "POST" })
  .validator((input: unknown) => updateSettingsSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await loadOrCreateSettings(userId);
    const [updated] = await db
      .update(userSettings)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(userSettings.userId, userId))
      .returning();
    return assertRow(updated, "Failed to update settings.");
  });
