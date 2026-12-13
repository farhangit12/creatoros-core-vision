import { createFileRoute } from "@tanstack/react-router";
import { BarChart3 } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/app/primitives";

export const Route = createFileRoute("/_app/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics — CreatorOS AI" },
      {
        name: "description",
        content: "Performance analytics will appear here once real channel data is connected.",
      },
    ],
  }),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Analytics" />
      <EmptyState
        icon={BarChart3}
        title="Not available yet"
        description="Performance analytics will appear here once real channel data is connected."
      />
    </div>
  );
}
