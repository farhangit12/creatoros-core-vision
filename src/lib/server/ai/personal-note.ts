import { personalNote } from "@/lib/personalization";
import { logger } from "@/lib/server/logger";
import { loadPersonalization } from "@/lib/server/personalization";

/** The person's saved preferences for the AI. Best effort: without them the AI still answers. */
export async function loadPersonalNote(userId: string): Promise<string | undefined> {
  try {
    return personalNote(await loadPersonalization(userId));
  } catch (error) {
    logger.warn("personalisation unavailable; continuing without it", {
      userId,
      error: error instanceof Error ? error.name : "unknown",
    });
    return undefined;
  }
}
