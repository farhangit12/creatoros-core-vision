import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { auth } from "@/lib/auth";
import { readAgeAnswer } from "@/lib/server/age-answer";
import { readSavedTheme } from "@/lib/server/saved-theme";
import { returnPath } from "@/lib/return-path";

const getCurrentSession = createServerFn({ method: "GET" }).handler(async () => {
  const session = await auth.api.getSession({ headers: getRequest().headers });
  if (!session) return null;
  // Without an answer, the app shows the age question instead of its pages (_app.tsx).
  const [age, theme] = await Promise.all([
    readAgeAnswer(session.user.id),
    readSavedTheme(session.user.id),
  ]);
  return { ...session, user: { ...session.user, age, theme } };
});

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getCurrentSession>>>["user"];

/**
 * Browser only: who is signed in, kept for five minutes so changing pages does
 * not wait for the server. It only decides whether to draw a page. Every server
 * function still checks the session itself.
 */
const KEEP_MS = 5 * 60_000;
let known: { user: SessionUser; at: number } | null = null;

export function rememberUser(user: SessionUser | null) {
  if (typeof window !== "undefined") known = user && { user, at: Date.now() };
}

export async function currentUser(): Promise<SessionUser | null> {
  if (known && Date.now() - known.at < KEEP_MS) return known.user;
  const user = (await getCurrentSession())?.user ?? null;
  rememberUser(user);
  return user;
}

/** For /login and /signup: a user who is already signed in goes straight to the app. */
export async function redirectIfSignedIn({ search }: { search: { next?: string | undefined } }) {
  rememberUser(null);
  let signedIn = false;
  try {
    signedIn = Boolean(await getCurrentSession());
  } catch {
    // If the session lookup fails, still show the form rather than breaking sign-in.
  }
  if (signedIn) throw redirect({ href: returnPath(search.next) });
}
