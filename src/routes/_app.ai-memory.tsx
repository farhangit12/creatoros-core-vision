import { useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Brain, FileText, List, Network, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageHeader, SectionLabel } from "@/components/app/primitives";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MemoryTree } from "@/components/app/memory-tree";
import { growBranches } from "@/lib/memory-tree";
import { listFiles } from "@/lib/server/files";
import {
  createMemory,
  deleteMemory,
  listIndexedFiles,
  listMemories,
  updateMemory,
} from "@/lib/server/knowledge";
import { cn } from "@/lib/utils";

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
/** Below this a list is easier to read than a tree. */
const TREE_FROM = 5;

function AiMemoryPage() {
  const queryClient = useQueryClient();
  const listFn = useServerFn(listMemories);
  const createFn = useServerFn(createMemory);
  const deleteFn = useServerFn(deleteMemory);
  const filesFn = useServerFn(listFiles);
  const indexedFn = useServerFn(listIndexedFiles);
  const [draft, setDraft] = useState("");
  const [chosenView, setChosenView] = useState<"tree" | "list" | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<{ branch: string; leafId?: string } | null>(null);

  const memories = useQuery({ queryKey: ["ai-memories"], queryFn: () => listFn() });
  const files = useQuery({ queryKey: ["files"], queryFn: () => filesFn() });
  const indexed = useQuery({ queryKey: ["indexed-files"], queryFn: () => indexedFn() });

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
  const readable = new Set(indexed.data?.map((f) => f.fileId));
  const branches = growBranches(
    memories.data ?? [],
    (files.data ?? []).filter((f) => readable.has(f.id)),
  );
  const total = branches.reduce((sum, b) => sum + b.leaves.length, 0);
  const view = chosenView ?? (total >= TREE_FROM ? "tree" : "list");
  const branch = branches.find((b) => b.name === picked?.branch) ?? branches[0];
  const contentById = new Map(memories.data?.map((m) => [m.id, m.content]));
  const row = (id: string) => (
    <MemoryRow
      key={id}
      id={id}
      content={contentById.get(id) ?? ""}
      highlighted={view === "tree" && picked?.leafId === id}
      deleting={removeMutation.isPending}
      onDelete={() => removeMutation.mutate(id)}
    />
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="AI Memory"
        description="Short notes the AI can look up when it chats with you or runs an agent. Only you can see them."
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
          <span className="text-xs text-text-muted">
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
        <p className="text-sm text-danger">Couldn't load your memories. Try refreshing.</p>
      ) : branch ? (
        <section>
          <SectionLabel
            aside={
              <div
                role="group"
                aria-label="View"
                className="flex gap-1 rounded-2xl bg-surface-2 p-1"
              >
                {(["tree", "list"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setChosenView(v)}
                    className="flex h-9 cursor-pointer items-center gap-2 rounded-xl px-3 text-[13px] text-text-muted hover:text-foreground aria-pressed:bg-surface-3 aria-pressed:text-foreground pointer-coarse:h-11"
                  >
                    {v === "tree" ? <Network className="size-4" /> : <List className="size-4" />}
                    {v === "tree" ? "Tree" : "List"}
                  </button>
                ))}
              </div>
            }
          >
            What the AI knows
          </SectionLabel>
          {view === "tree" ? (
            <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
              <div>
                <MemoryTree
                  branches={branches}
                  selected={{ ...picked, branch: branch.name }}
                  leavingId={removeMutation.isPending ? removeMutation.variables : undefined}
                  onSelect={(next) => {
                    setPicked(next);
                    // On a phone the notes sit below the tree, so bring them into view.
                    requestAnimationFrame(() =>
                      detailRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
                    );
                  }}
                />
                <p className="mt-3 text-center text-[13px] text-text-muted">
                  Sorted by the words in each note. Every leaf is a real note or file.
                </p>
              </div>
              <div
                ref={detailRef}
                className="scroll-mb-28 overflow-hidden rounded-3xl bg-surface lg:sticky lg:top-24"
              >
                <h3 className="px-5 pt-5 text-[15px] font-medium">
                  {branch.name}{" "}
                  <span className="font-normal text-text-muted">{branch.leaves.length}</span>
                </h3>
                <ul
                  tabIndex={0}
                  aria-label={`${branch.name} items`}
                  className="mt-2 max-h-[60vh] divide-y divide-border-subtle overflow-y-auto"
                >
                  {branch.leaves.map((leaf) =>
                    leaf.kind === "memory" ? (
                      row(leaf.id)
                    ) : (
                      <DocumentRow
                        key={leaf.id}
                        name={leaf.label}
                        highlighted={picked?.leafId === leaf.id}
                      />
                    ),
                  )}
                </ul>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-border-subtle overflow-hidden rounded-3xl bg-surface">
              {memories.data?.map((m) => row(m.id))}
              {branches
                .find((b) => b.name === "Documents")
                ?.leaves.map((d) => (
                  <DocumentRow key={d.id} name={d.label} />
                ))}
            </ul>
          )}
        </section>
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

function DocumentRow({ name, highlighted }: { name: string; highlighted?: boolean }) {
  return (
    <li className={cn("flex items-center gap-3 px-5 py-4", highlighted && "bg-accent-tint")}>
      <FileText className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
      <p className="min-w-0 flex-1 truncate text-sm">{name}</p>
      <Link
        to="/knowledge-base"
        aria-label={`Open ${name} in Knowledge Base`}
        className="text-[13px] text-accent-brand underline underline-offset-4"
      >
        Open
      </Link>
    </li>
  );
}

function MemoryRow({
  id,
  content,
  highlighted,
  deleting,
  onDelete,
}: {
  id: string;
  content: string;
  highlighted: boolean;
  deleting: boolean;
  onDelete: () => void;
}) {
  const queryClient = useQueryClient();
  const updateFn = useServerFn(updateMemory);
  const [draft, setDraft] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (next: string) => updateFn({ data: { id, content: next } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["ai-memories"] });
      setDraft(null);
      toast.success("Memory updated");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Couldn't update memory."),
  });

  if (draft !== null) {
    return (
      <li className="px-5 py-4">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (draft.trim()) save.mutate(draft.trim());
          }}
        >
          <Textarea
            autoFocus
            aria-label="Edit memory"
            value={draft}
            maxLength={MAX_LENGTH}
            rows={3}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!draft.trim() || save.isPending}>
              {save.isPending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </li>
    );
  }
  return (
    <li
      className={cn(
        "flex items-start justify-between gap-3 py-3 pl-5 pr-3 transition-colors duration-200",
        highlighted && "bg-accent-tint",
      )}
    >
      <p className="min-w-0 whitespace-pre-wrap break-words py-2 text-sm text-foreground">
        {content}
      </p>
      <div className="flex shrink-0">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Edit memory"
          onClick={() => setDraft(content)}
        >
          <Pencil className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Delete memory"
          disabled={deleting}
          onClick={onDelete}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </li>
  );
}
