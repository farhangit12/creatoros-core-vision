import { createFileRoute } from "@tanstack/react-router";
import { Repeat } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/app/primitives";

export const Route = createFileRoute("/_app/repurpose")({
  head: () => ({
    meta: [
      { title: "Repurpose — Cognition AI" },
      { name: "description", content: "Repurpose isn't available yet." },
    ],
  }),
  component: RepurposePage,
});

function RepurposePage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Repurpose" />
      <EmptyState
        icon={Repeat}
        title="Not available yet"
        description="Repurpose isn't available yet."
      />
    </div>
  );
}
