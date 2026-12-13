import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { auth } from "@/lib/auth";

export const getCurrentSession = createServerFn({ method: "GET" }).handler(async () => {
  return auth.api.getSession({ headers: getRequest().headers });
});

/** For /login and /signup: a user who is already signed in goes straight to the app. */
export async function redirectIfSignedIn() {
  let signedIn = false;
  try {
    signedIn = Boolean(await getCurrentSession());
  } catch {
    // If the session lookup fails, still show the form rather than breaking sign-in.
  }
  if (signedIn) throw redirect({ to: "/dashboard" });
}
