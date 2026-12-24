import { useEffect } from "react";
import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/app/app-shell";
import { currentUser, rememberUser } from "@/lib/session";

export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    const user = await currentUser();
    if (!user) {
      throw redirect({ to: "/login" });
    }
    return { user };
  },
  component: AppLayout,
});

function AppLayout() {
  const { user } = Route.useRouteContext();
  // The first page was checked on the server; the browser starts from that answer.
  useEffect(() => rememberUser(user), [user]);
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
