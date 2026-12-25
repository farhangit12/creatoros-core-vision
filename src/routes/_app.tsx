import { Suspense, lazy, useEffect } from "react";
import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/app/app-shell";
import { HOME_PATH } from "@/lib/return-path";
import { currentUser, rememberUser } from "@/lib/session";

const AgeQuestion = lazy(() => import("@/components/app/age-question"));

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const user = await currentUser();
    if (!user) {
      // Signing in comes back to the page that was asked for.
      throw redirect({
        to: "/login",
        search: location.pathname === HOME_PATH ? {} : { next: location.href },
      });
    }
    return { user };
  },
  component: AppLayout,
});

function AppLayout() {
  const { user } = Route.useRouteContext();
  // The first page was checked on the server; the browser starts from that answer.
  useEffect(() => rememberUser(user), [user]);
  if (user.age !== "ok")
    return (
      <Suspense>
        <AgeQuestion user={user} />
      </Suspense>
    );
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
