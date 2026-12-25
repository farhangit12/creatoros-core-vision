import { createFileRoute } from "@tanstack/react-router";
import { LayoutTemplate } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/app/primitives";

export const Route = createFileRoute("/_app/templates")({
  head: () => ({
    meta: [
      { title: "Templates — Cognition AI" },
      { name: "description", content: "Reusable templates aren't available yet." },
    ],
  }),
  component: TemplatesPage,
});

function TemplatesPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Templates" />
      <EmptyState
        icon={LayoutTemplate}
        title="Not available yet"
        description="Reusable templates aren't available yet."
      />
    </div>
  );
}
