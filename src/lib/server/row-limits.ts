import { count, eq } from "drizzle-orm";
import { db } from "@/db";
import type { plannerItems, projects } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { assertStorageSpace } from "@/lib/server/free-limits";

/** Far above real use: it only stops one account from filling the shared free database. */
export const MAX_ROWS_PER_PERSON = 2_000;

export async function assertRoomFor(
  userId: string,
  table: typeof projects | typeof plannerItems,
  what: string,
): Promise<void> {
  await assertStorageSpace("database");
  const [row] = await db.select({ n: count() }).from(table).where(eq(table.userId, userId));
  if ((row?.n ?? 0) >= MAX_ROWS_PER_PERSON)
    throw new UserError(
      `You have ${MAX_ROWS_PER_PERSON.toLocaleString("en")} ${what}, which is the most we can keep. Delete some first.`,
    );
}
