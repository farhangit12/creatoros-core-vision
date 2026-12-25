import { getRequest } from "@tanstack/react-start/server";
import { auth } from "@/lib/auth";
import { LruCache } from "@/lib/ds/lru-cache";
import { RateLimiter } from "@/lib/ds/rate-limit";
import { UserError } from "@/lib/errors";
import { readAgeAnswer } from "@/lib/server/age-answer";
import { runInBackground } from "@/lib/server/execution-context";
import { trackDatabaseHours } from "@/lib/server/free-limits";
import { SIGNED_OUT_MESSAGE } from "@/lib/signed-out";

// Every change a person makes goes through here: 120 at once, then two a second, on each server instance.
// AI calls have their own stricter, shared limit (rate-limit.ts).
const changes = new RateLimiter(120, 2);

/** People this server instance already knows are old enough. The answer never changes back. */
const oldEnough = new LruCache<true>(5000, 60 * 60_000);

/** The signed-in user, whatever their age. Only for the age question itself. */
export async function requireSession() {
  const request = getRequest();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) throw new UserError(SIGNED_OUT_MESSAGE);
  if (request.method === "POST" && !changes.take(session.user.id).allowed)
    throw new UserError("That was a lot of changes at once. Wait a few seconds and try again.");
  runInBackground(trackDatabaseHours());
  return session.user;
}

/** The signed-in user, taken from the session cookie. Throws when signed out, or before the age question is answered. */
export async function requireUser() {
  const user = await requireSession();
  if (!oldEnough.get(user.id)) {
    if ((await readAgeAnswer(user.id)) !== "ok")
      throw new UserError("Reload the page and answer the question about your age first.");
    oldEnough.set(user.id, true);
  }
  return user;
}

export async function requireUserId(): Promise<string> {
  return (await requireUser()).id;
}
