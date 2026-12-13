import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Brain, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, EmptyState } from "@/components/app/primitives";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createMemory, deleteMemory, listMemories } from "@/lib/server/knowledge";

export const Route = createFileRoute("/_app/ai-memory")({
  head: () => ({
    meta: [
      { title: "AI Memory — CreatorOS AI" },
      { name: "description", content: "Facts and preferences the AI remembers about you." },
      { property: "og:title", content: "AI Memory — CreatorOS AI" },
      { property: "og:description", content: "Facts and preferences the AI remembers about you." },
    ],
  }),
  component: AiMemoryPage,
});

const MAX_LENGTH = 2000;

function AiMemoryPage() {
  const queryClient = useQueryClient();
  const listFn = useServerFn(listMemories);
  const createFn = useServerFn(createMemory);
  const deleteFn = useServerFn(deleteMemory);
  const [draft, setDraft] = useState("");

  const memories = useQuery({ queryKey: ["ai-memories"], queryFn: () => listFn() });

  const addMutation = useMutation({
    mutationFn: (content: string) => createFn({ data: { content } }),
    onSuccess: () => {
      setDraft("");
      toast.success("Memory saved");
      void queryClient.invalidateQueries({ queryKey: ["ai-memories"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Couldn't save memory."),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Memory deleted");
      void queryClient.invalidateQueries({ queryKey: ["ai-memories"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Couldn't delete memory."),
  });

  const trimmed = draft.trim();

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Intelligence"
        title="AI Memory"
        description="Short notes the AI can look up when it chats with you or runs an agent. Only you can see them. If server embeddings aren't configured, matching falls back to plain keywords."
      />

      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (trimmed) addMutation.mutate(trimmed);
        }}
      >
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={MAX_LENGTH}
          rows={3}
          placeholder="e.g. My channel is about budget travel. I prefer a casual, funny tone."
          aria-label="New memory"
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-text-subtle">
            {draft.length}/{MAX_LENGTH}
          </span>
          <Button type="submit" disabled={!trimmed || addMutation.isPending}>
            {addMutation.isPending ? "Saving…" : "Save memory"}
          </Button>
        </div>
      </form>

      {memories.isLoading ? (
        <p className="text-sm text-text-muted">Loading…</p>
      ) : memories.isError ? (
        <p className="text-sm text-destructive">Couldn't load your memories. Try refreshing.</p>
      ) : memories.data && memories.data.length > 0 ? (
        <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border bg-surface">
          {memories.data.map((memory) => (
            <li key={memory.id} className="flex items-start justify-between gap-4 px-5 py-4">
              <p className="whitespace-pre-wrap text-sm text-foreground">{memory.content}</p>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Delete memory"
                disabled={removeMutation.isPending}
                onClick={() => removeMutation.mutate(memory.id)}
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={Brain}
          title="No memories yet"
          description="Add a note above and the AI can use it in your chats and agent runs."
        />
      )}
    </div>
  );
}
