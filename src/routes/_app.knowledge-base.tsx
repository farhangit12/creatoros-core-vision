import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Database } from "lucide-react";
import { toast } from "sonner";
import { allPages } from "@/lib/all-pages";
import { PageHeader, EmptyState } from "@/components/app/primitives";
import { Button } from "@/components/ui/button";
import { listFiles } from "@/lib/server/files";
import { indexFileAction, listIndexedFiles } from "@/lib/server/knowledge";

export const Route = createFileRoute("/_app/knowledge-base")({
  head: () => ({
    meta: [
      { title: "Knowledge Base — CreatorOS AI" },
      { name: "description", content: "Let the AI search your own documents." },
      { property: "og:title", content: "Knowledge Base — CreatorOS AI" },
      { property: "og:description", content: "Let the AI search your own documents." },
    ],
  }),
  component: KnowledgeBasePage,
});

const INDEXABLE = new Set(["text/plain", "application/pdf"]);

function KnowledgeBasePage() {
  const queryClient = useQueryClient();
  const listFilesFn = useServerFn(listFiles);
  const listIndexedFn = useServerFn(listIndexedFiles);
  const indexFn = useServerFn(indexFileAction);

  const filesQuery = useQuery({
    queryKey: ["files"],
    queryFn: () => allPages((offset) => listFilesFn({ data: { offset } })),
  });
  const indexedQuery = useQuery({ queryKey: ["indexed-files"], queryFn: () => listIndexedFn() });

  const indexMutation = useMutation({
    mutationFn: (fileId: string) => indexFn({ data: { fileId } }),
    onSuccess: (result) => {
      toast.success(
        `Indexed ${result.indexedChunks} ${result.indexedChunks === 1 ? "passage" : "passages"}`,
      );
      void queryClient.invalidateQueries({ queryKey: ["indexed-files"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Couldn't index this file."),
  });

  const chunkCounts = new Map((indexedQuery.data ?? []).map((row) => [row.fileId, row.chunks]));
  const indexable = (filesQuery.data ?? []).filter((file) => INDEXABLE.has(file.mimeType));
  const loading = filesQuery.isLoading || indexedQuery.isLoading;
  const failed = filesQuery.isError || indexedQuery.isError;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Knowledge Base"
        description="Index a text or PDF file and the AI can look things up in it while you chat. It costs 1 to 8 credits, depending on length."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/files">Add files</Link>
          </Button>
        }
      />

      {loading ? (
        <p className="text-sm text-text-muted">Loading…</p>
      ) : failed ? (
        <p className="text-sm text-danger">Couldn't load your files. Try refreshing.</p>
      ) : indexable.length === 0 ? (
        <EmptyState
          icon={Database}
          title="No indexable files"
          description="Upload a .txt or .pdf file in Files, then come back to index it."
          action={
            <Button asChild variant="outline">
              <Link to="/files">Go to Files</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border-subtle overflow-hidden rounded-3xl bg-surface">
          {indexable.map((file) => {
            const chunks = chunkCounts.get(file.id) ?? 0;
            const pending = indexMutation.isPending && indexMutation.variables === file.id;
            return (
              <li key={file.id} className="flex items-center justify-between gap-4 px-5 py-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
                  <p className="mt-1 text-xs text-text-muted">
                    {chunks > 0
                      ? `Ready · ${chunks} ${chunks === 1 ? "passage" : "passages"}`
                      : "Not indexed yet, so the AI can't read it"}
                  </p>
                </div>
                <Button
                  variant={chunks > 0 ? "outline" : "default"}
                  size="sm"
                  disabled={indexMutation.isPending}
                  onClick={() => indexMutation.mutate(file.id)}
                >
                  {pending ? "Indexing…" : chunks > 0 ? "Re-index" : "Index"}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
