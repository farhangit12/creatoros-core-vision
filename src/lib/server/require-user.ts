import { getRequest } from "@tanstack/react-start/server";
import { auth } from "@/lib/auth";
import { RateLimiter } from "@/lib/ds/rate-limit";
import { UserError } from "@/lib/errors";
import { runInBackground } from "@/lib/server/execution-context";
import { trackDatabaseHours } from "@/lib/server/free-limits";
import { SIGNED_OUT_MESSAGE } from "@/lib/signed-out";

// Every change a person makes goes through here: 120 at once, then two a second, on each server instance.
// AI calls have their own stricter, shared limit (rate-limit.ts).
const changes = new RateLimiter(120, 2);

/** The signed-in user, taken from the session cookie. Throws when signed out. */
export async function requireUser() {
  const request = getRequest();
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) throw new UserError(SIGNED_OUT_MESSAGE);
  if (request.method === "POST" && !changes.take(session.user.id).allowed)
    throw new UserError("That was a lot of changes at once. Wait a few seconds and try again.");
  runInBackground(trackDatabaseHours());
  return session.user;
}

export async function requireUserId(): Promise<string> {
  return (await requireUser()).id;
}
