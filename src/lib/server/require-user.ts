import { getRequest } from "@tanstack/react-start/server";
import { auth } from "@/lib/auth";
import { UserError } from "@/lib/errors";

/** The signed-in user, taken from the session cookie. Throws when signed out. */
export async function requireUser() {
  const session = await auth.api.getSession({ headers: getRequest().headers });
  if (!session) throw new UserError("Not authenticated.");
  return session.user;
}

export async function requireUserId(): Promise<string> {
  return (await requireUser()).id;
}
