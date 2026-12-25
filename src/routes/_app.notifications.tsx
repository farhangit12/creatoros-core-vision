import { createFileRoute } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/app/primitives";

export const Route = createFileRoute("/_app/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — Cognition AI" },
      { name: "description", content: "A full notifications page isn't available yet." },
    ],
  }),
  component: NotificationsPage,
});

function NotificationsPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Notifications" />
      <EmptyState
        icon={Bell}
        title="Not available yet"
        description="A full notifications page isn't available yet."
      />
    </div>
  );
}
