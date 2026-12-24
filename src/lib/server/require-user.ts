import { getRequest } from "@tanstack/react-start/server";
import { auth } from "@/lib/auth";
import { UserError } from "@/lib/errors";
import { runInBackground } from "@/lib/server/execution-context";
import { trackDatabaseHours } from "@/lib/server/free-limits";

/** The signed-in user, taken from the session cookie. Throws when signed out. */
export async function requireUser() {
  const session = await auth.api.getSession({ headers: getRequest().headers });
  if (!session) throw new UserError("Not authenticated.");
  runInBackground(trackDatabaseHours());
  return session.user;
}

export async function requireUserId(): Promise<string> {
  return (await requireUser()).id;
}
