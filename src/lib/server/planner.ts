import { createServerFn } from "@tanstack/react-start";
import { UserError } from "@/lib/errors";
import { MAX_LIST_ROWS } from "@/lib/server/list-limit";
import { parsePage, type PageInput } from "@/lib/server/page-input";
import { requireUserId } from "@/lib/server/require-user";
import { isOwnCloudinaryUrl } from "@/lib/server/files-storage";
import { assertRoomFor } from "@/lib/server/row-limits";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { plannerItems, projects } from "@/db/schema";

export type PlannerItemRecord = typeof plannerItems.$inferSelect;

const PLATFORM_IDS = ["youtube", "instagram", "tiktok", "linkedin", "x"] as const;
const PLANNER_STAGES = ["Idea", "Draft", "Review", "Ready", "Scheduled", "Published"] as const;

function assertRow<T>(row: T | undefined, message: string): T {
  if (!row) {
    throw new Error(message);
  }
  return row;
}

async function assertOwnedProject(userId: string, projectId: string): Promise<void> {
  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)));
  if (!project) {
    throw new UserError("Project not found.");
  }
}

/** Pages only show pictures from our own storage, so another address would just look broken. */
function assertOwnCover(url: string | null | undefined): void {
  if (url && !isOwnCloudinaryUrl(url)) throw new UserError("That cover image can't be used.");
}

async function loadOwnedItem(userId: string, itemId: string): Promise<PlannerItemRecord> {
  const [item] = await db
    .select()
    .from(plannerItems)
    .where(and(eq(plannerItems.id, itemId), eq(plannerItems.userId, userId)));
  if (!item) {
    throw new UserError("Content item not found.");
  }
  return item;
}

const createPlannerItemSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required.").max(200),
    platform: z.enum(PLATFORM_IDS),
    projectId: z.string().min(1).nullable().optional(),
    stage: z.enum(PLANNER_STAGES).optional(),
    coverImage: z.string().trim().url().max(1000).nullable().optional(),
    day: z.number().int().min(1).max(31),
    scheduledAt: z.coerce.date(),
  })
  .strict();

const updatePlannerItemSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().trim().min(1).max(200).optional(),
    platform: z.enum(PLATFORM_IDS).optional(),
    projectId: z.string().min(1).nullable().optional(),
    stage: z.enum(PLANNER_STAGES).optional(),
    coverImage: z.string().trim().url().max(1000).nullable().optional(),
    day: z.number().int().min(1).max(31).optional(),
    scheduledAt: z.coerce.date().optional(),
  })
  .strict();

const itemIdSchema = z.object({ id: z.string().min(1) }).strict();

export const listPlannerItems = createServerFn({ method: "GET" })
  .validator((input: PageInput) => parsePage(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    return db
      .select()
      .from(plannerItems)
      .where(eq(plannerItems.userId, userId))
      .orderBy(desc(plannerItems.scheduledAt), plannerItems.id)
      .limit(MAX_LIST_ROWS)
      .offset(data.offset);
  });

export const createPlannerItem = createServerFn({ method: "POST" })
  .validator((input: unknown) => createPlannerItemSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    assertOwnCover(data.coverImage);
    await assertRoomFor(userId, plannerItems, "planner items");
    if (data.projectId) {
      await assertOwnedProject(userId, data.projectId);
    }
    const [created] = await db
      .insert(plannerItems)
      .values({
        id: crypto.randomUUID(),
        userId,
        projectId: data.projectId ?? null,
        title: data.title,
        platform: data.platform,
        stage: data.stage ?? "Idea",
        coverImage: data.coverImage ?? null,
        day: data.day,
        scheduledAt: data.scheduledAt,
      })
      .returning();
    return assertRow(created, "Failed to create content item.");
  });

export const updatePlannerItem = createServerFn({ method: "POST" })
  .validator((input: unknown) => updatePlannerItemSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const item = await loadOwnedItem(userId, data.id);
    if (data.coverImage !== item.coverImage) assertOwnCover(data.coverImage);
    if (data.projectId) {
      await assertOwnedProject(userId, data.projectId);
    }
    const { id, ...fields } = data;
    const [updated] = await db
      .update(plannerItems)
      .set({ ...fields, updatedAt: new Date() })
      .where(and(eq(plannerItems.id, id), eq(plannerItems.userId, userId)))
      .returning();
    return assertRow(updated, "Failed to update content item.");
  });

export const deletePlannerItem = createServerFn({ method: "POST" })
  .validator((input: unknown) => itemIdSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await loadOwnedItem(userId, data.id);
    await db
      .delete(plannerItems)
      .where(and(eq(plannerItems.id, data.id), eq(plannerItems.userId, userId)));
    return { id: data.id };
  });
