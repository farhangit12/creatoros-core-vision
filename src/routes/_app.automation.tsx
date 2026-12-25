import { createFileRoute } from "@tanstack/react-router";
import { Workflow } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/app/primitives";

export const Route = createFileRoute("/_app/automation")({
  head: () => ({
    meta: [
      { title: "Automation — Cognition AI" },
      { name: "description", content: "Automated workflows aren't available yet." },
    ],
  }),
  component: AutomationPage,
});

function AutomationPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Automation" />
      <EmptyState
        icon={Workflow}
        title="Not available yet"
        description="Automated workflows aren't available yet."
      />
    </div>
  );
}
