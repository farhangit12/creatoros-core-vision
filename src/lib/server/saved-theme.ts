import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userSettings } from "@/db/schema";

/** The theme kept in the account. Undefined for someone who never opened the app. */
export async function readSavedTheme(userId: string): Promise<string | undefined> {
  const [row] = await db
    .select({ theme: userSettings.theme })
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);
  return row?.theme;
}
