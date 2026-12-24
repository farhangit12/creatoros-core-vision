import { createServerFn } from "@tanstack/react-start";
import { and, count, desc, eq, gte, lt, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { aiGenerations, plannerItems, projects } from "@/db/schema";
import { requireUserId } from "@/lib/server/require-user";
import { getCreditSpend } from "@/lib/server/credits";
import { utcMidnightToday } from "@/lib/server/ai/generation-records";

const RECENT = 5;
const PLANNER_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

const schema = z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]) }).strict();

/** Everything on the Analytics page, for one person and one period. Days are UTC, like credits. */
export const getAnalytics = createServerFn({ method: "GET" })
  .validator((input: { days: 7 | 30 | 90 }) => schema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const today = utcMidnightToday().getTime();
    const from = new Date(today - (data.days - 1) * DAY);
    const before = new Date(from.getTime() - data.days * DAY);
    const mine = and(eq(aiGenerations.userId, userId), eq(aiGenerations.status, "completed"));
    const day = sql<string>`to_char(${aiGenerations.createdAt}, 'YYYY-MM-DD')`;

    const [grouped, [previous], creditsUsed, [work], [scheduled], recentProjects, recentWork] =
      await Promise.all([
        // At most 90 days times five tools.
        db
          .select({ day, feature: aiGenerations.feature, count: count() })
          .from(aiGenerations)
          .where(and(mine, gte(aiGenerations.createdAt, from)))
          .groupBy(day, aiGenerations.feature),
        db
          .select({ count: count() })
          .from(aiGenerations)
          .where(
            and(mine, gte(aiGenerations.createdAt, before), lt(aiGenerations.createdAt, from)),
          ),
        getCreditSpend(db, userId, from),
        db
          .select({ count: count() })
          .from(projects)
          .where(and(eq(projects.userId, userId), eq(projects.archived, false))),
        db
          .select({ count: count() })
          .from(plannerItems)
          .where(
            and(
              eq(plannerItems.userId, userId),
              gte(plannerItems.scheduledAt, new Date()),
              lte(plannerItems.scheduledAt, new Date(Date.now() + PLANNER_DAYS * DAY)),
            ),
          ),
        db
          .select({
            id: projects.id,
            name: projects.name,
            status: projects.status,
            updatedAt: projects.updatedAt,
          })
          .from(projects)
          .where(and(eq(projects.userId, userId), eq(projects.archived, false)))
          .orderBy(desc(projects.updatedAt))
          .limit(RECENT),
        db
          .select({
            id: aiGenerations.id,
            feature: aiGenerations.feature,
            status: aiGenerations.status,
            conversationId: aiGenerations.conversationId,
            createdAt: aiGenerations.createdAt,
            // What the person asked for, when the work kept it.
            title: sql<
              string | null
            >`left(coalesce(nullif(${aiGenerations.input}->>'topic', ''), ${aiGenerations.input}->>'prompt'), 120)`,
          })
          .from(aiGenerations)
          .where(eq(aiGenerations.userId, userId))
          .orderBy(desc(aiGenerations.createdAt))
          .limit(RECENT),
      ]);

    const perDay = new Map<string, number>();
    const perTool = new Map<string, number>();
    for (const row of grouped) {
      perDay.set(row.day, (perDay.get(row.day) ?? 0) + row.count);
      perTool.set(row.feature, (perTool.get(row.feature) ?? 0) + row.count);
    }
    return {
      days: Array.from({ length: data.days }, (_, i) => {
        const date = new Date(from.getTime() + i * DAY).toISOString().slice(0, 10);
        return { date, count: perDay.get(date) ?? 0 };
      }),
      tools: [...perTool]
        .map(([feature, made]) => ({ feature, count: made }))
        .sort((a, b) => b.count - a.count),
      made: grouped.reduce((sum, row) => sum + row.count, 0),
      madeBefore: previous?.count ?? 0,
      creditsUsed,
      projects: work?.count ?? 0,
      scheduled: scheduled?.count ?? 0,
      recentProjects,
      recentWork,
    };
  });
