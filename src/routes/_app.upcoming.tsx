import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/app/primitives";

export const Route = createFileRoute("/_app/upcoming")({
  head: () => ({
    meta: [
      { title: "Upcoming — CreatorOS AI" },
      { name: "description", content: "Upcoming isn't available yet." },
    ],
  }),
  component: UpcomingPage,
});

function UpcomingPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Upcoming" />
      <EmptyState
        icon={CalendarClock}
        title="Not available yet"
        description="Scheduling isn't available yet."
      />
    </div>
  );
}
