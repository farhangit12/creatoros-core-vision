import { createFileRoute } from "@tanstack/react-router";
import { Video } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/app/primitives";

export const Route = createFileRoute("/_app/video-studio")({
  head: () => ({
    meta: [
      { title: "Video Studio — CreatorOS AI" },
      { name: "description", content: "Video generation isn't available yet." },
    ],
  }),
  component: VideoStudioPage,
});

function VideoStudioPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Video Studio" />
      <EmptyState
        icon={Video}
        title="Not available yet"
        description="Video generation isn't available yet."
      />
    </div>
  );
}
