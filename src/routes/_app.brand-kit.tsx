import { createFileRoute } from "@tanstack/react-router";
import { Palette } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/app/primitives";

export const Route = createFileRoute("/_app/brand-kit")({
  head: () => ({
    meta: [
      { title: "Brand Kit — Cognition AI" },
      { name: "description", content: "Brand Kit isn't available yet." },
    ],
  }),
  component: BrandKitPage,
});

function BrandKitPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Brand Kit" />
      <EmptyState
        icon={Palette}
        title="Not available yet"
        description="Brand Kit isn't available yet."
      />
    </div>
  );
}
