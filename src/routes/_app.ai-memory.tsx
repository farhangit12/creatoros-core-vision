import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createFileRoute, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileText, List, Pencil, Plus, Search, Trash2, Waypoints, X } from "lucide-react";
import { toast } from "sonner";
import { allPages } from "@/lib/all-pages";
import { PagePanel, PagePanelButton } from "@/components/app/page-panel";
import { Segmented } from "@/components/app/segmented";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MemoryMap, type Picked, TOPIC_COLORS } from "@/components/app/memory-map";
import { buildMap } from "@/lib/memory-map";
import { growBranches } from "@/lib/memory-tree";
import { listFiles } from "@/lib/server/files";
import {
  createMemory,
  deleteMemory,
  listIndexedFiles,
  listMemories,
  updateMemory,
} from "@/lib/server/knowledge";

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
/** The open card, in pixels: beside the map on a laptop, under it on a phone. */
const CARD = { width: 372, phoneHeight: 300 };
const wide = "(min-width: 1024px)";
const watchWide = (changed: () => void) => {
  const media = window.matchMedia(wide);
  media.addEventListener("change", changed);
  return () => media.removeEventListener("change", changed);
};

function AiMemoryPage() {
  const queryClient = useQueryClient();
  const listFn = useServerFn(listMemories);
  const createFn = useServerFn(createMemory);
  const deleteFn = useServerFn(deleteMemory);
  const filesFn = useServerFn(listFiles);
  const indexedFn = useServerFn(listIndexedFiles);
  const [draft, setDraft] = useState("");
  const [view, setView] = useState<"map" | "list">("map");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Picked | null>(null);
  const isWide = useSyncExternalStore(
    watchWide,
    () => window.matchMedia(wide).matches,
    () => true,
  );

  const memories = useQuery({ queryKey: ["ai-memories"], queryFn: () => listFn() });
  const files = useQuery({
    queryKey: ["files"],
    queryFn: () => allPages((offset) => filesFn({ data: { offset } })),
  });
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
  const { branches, map } = useMemo(() => {
    const parts = new Map(indexed.data?.map((f) => [f.fileId, f.chunks]));
    const grown = growBranches(
      memories.data ?? [],
      (files.data ?? []).filter((f) => parts.has(f.id)),
    );
    return { branches: grown, map: buildMap(grown, parts) };
  }, [memories.data, files.data, indexed.data]);
  // A search result opens its note's card.
  const navigate = useNavigate();
  const openId = useRouterState({ select: (s) => s.location.state.openId });
  useEffect(() => {
    const home = openId && branches.find((b) => b.leaves.some((l) => l.id === openId));
    if (!home) return;
    setView("map");
    setPicked({ branch: home.name, leafId: openId });
    void navigate({ to: "/ai-memory", replace: true, viewTransition: false });
  }, [openId, branches, navigate]);
  const total = branches.reduce((sum, b) => sum + b.leaves.length, 0);
  const documents = branches.find((b) => b.name === "Documents")?.leaves ?? [];
  const contentById = new Map(memories.data?.map((m) => [m.id, m.content]));

  // A deleted note, or a topic that emptied, closes its card by itself.
  const branch = branches.find((b) => b.name === picked?.branch);
  const leaf = branch?.leaves.find((l) => l.id === picked?.leafId);
  const open = useMemo<Picked | null>(
    () => (branch?.name ? { branch: branch.name, ...(leaf?.id ? { leafId: leaf.id } : {}) } : null),
    [branch?.name, leaf?.id],
  );
  const linked = leaf
    ? map.links.flatMap(([a, b]) => {
        const [one, two] = [map.dots[a]!, map.dots[b]!];
        return one.id === leaf.id ? [two] : two.id === leaf.id ? [one] : [];
      })
    : [];
  const q = query.trim().toLowerCase();
  const matches = (text: string) => text.toLowerCase().includes(q);
  const found = q ? branches.flatMap((b) => b.leaves).filter((l) => matches(l.label)).length : 0;
  const row = (id: string) => (
    <MemoryRow
      key={id}
      id={id}
      content={contentById.get(id) ?? ""}
      deleting={removeMutation.isPending}
      onDelete={() => removeMutation.mutate(id)}
    />
  );
  const item = (l: { id: string; label: string; kind: "memory" | "document" }) =>
    l.kind === "memory" ? row(l.id) : <DocumentRow key={l.id} name={l.label} />;

  const header = (
    <header className="pointer-events-none relative z-10 flex flex-wrap items-center gap-x-4 gap-y-3 *:pointer-events-auto">
      <div className="mr-auto">
        <h1 className="text-[24px] font-medium leading-tight tracking-[-0.03em] text-foreground sm:text-[28px]">
          AI Memory
        </h1>
        {memories.isSuccess ? (
          <p className="mt-0.5 text-[13px] text-text-muted" role="status">
            {q
              ? `${found} ${found === 1 ? "match" : "matches"}`
              : `${total} ${total === 1 ? "item" : "items"}, ${map.links.length} ${map.links.length === 1 ? "link" : "links"}`}
          </p>
        ) : null}
      </div>
      <PagePanelButton>
        <Plus />
        Add note
      </PagePanelButton>
      <label className="relative min-w-0 max-sm:order-1 max-sm:grow max-sm:basis-44 sm:w-60">
        <span className="sr-only">Find a note</span>
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-text-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPicked(null); // back to the whole map, so no match hides behind the card
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || !q) return;
            const hit = branches
              .flatMap((b) =>
                b.leaves.map((l) => ({ branch: b.name, leafId: l.id, label: l.label })),
              )
              .find((l) => matches(l.label));
            if (hit) setPicked({ branch: hit.branch, leafId: hit.leafId });
          }}
          placeholder="Find a note"
          className="h-11 w-full rounded-xl border border-border bg-surface pl-10 pr-4 text-[14px] text-foreground placeholder:text-text-muted"
        />
      </label>
      <Segmented
        className="max-sm:order-1"
        label="View"
        value={view}
        onChange={setView}
        options={[
          { value: "map", label: "Web", icon: Waypoints },
          { value: "list", label: "List", icon: List },
        ]}
      />
    </header>
  );

  return (
    <>
      <PagePanel title="Add a note">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (trimmed) addMutation.mutate(trimmed);
          }}
        >
          <h2 className="px-1 text-[15px] font-medium">Add a note</h2>
          <Textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={MAX_LENGTH}
            rows={5}
            placeholder="e.g. My channel is about budget travel. I prefer a casual, funny tone."
            aria-label="New memory"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="pl-1 text-xs text-text-muted">
              {draft.length}/{MAX_LENGTH}
            </span>
            <Button type="submit" disabled={!trimmed || addMutation.isPending}>
              {addMutation.isPending ? "Saving…" : "Save memory"}
            </Button>
          </div>
        </form>
        <p className="mt-5 px-1 text-[13px] leading-relaxed text-text-muted">
          The AI can look these up when it chats with you or runs an agent. Only you can see them.
        </p>
        <Link
          to="/knowledge-base"
          className="mt-3 flex min-h-11 items-center gap-3 rounded-2xl px-1 text-[14px] text-foreground underline-offset-4 hover:underline"
        >
          <FileText className="size-4 text-text-muted" aria-hidden="true" />
          Add a file for the AI to read
        </Link>
      </PagePanel>

      {view === "map" ? (
        <div className="night peak -mx-4 -mb-20 -mt-6 h-[calc(100dvh-4.5rem)] min-h-[520px] overflow-hidden rounded-3xl p-4 sm:-mx-7 sm:p-5 lg:-mx-9 lg:-mt-8 lg:h-[calc(100dvh-5.25rem)] lg:rounded-3xl">
          {memories.isSuccess ? (
            <MemoryMap
              map={map}
              picked={open}
              query={query}
              covered={{
                right: open && isWide ? CARD.width : 0,
                bottom: open && !isWide ? CARD.phoneHeight : 0,
              }}
              onPick={setPicked}
            />
          ) : null}
          {header}
          {memories.isLoading ? (
            <p className="absolute inset-x-0 top-1/2 text-center text-sm">Loading…</p>
          ) : memories.isError ? (
            <p className="absolute inset-x-0 top-1/2 text-center text-sm text-danger">
              Couldn't load your memories. Try refreshing.
            </p>
          ) : total === 0 ? (
            <div className="pointer-events-none absolute inset-x-6 top-[62%] text-center">
              <p className="text-[18px] font-medium">Nothing here yet</p>
              <p className="mx-auto mt-1 max-w-sm text-[14px] text-text-muted">
                Each note you add becomes a light in this web.
              </p>
            </div>
          ) : null}
          {open && branch ? (
            <section
              aria-label={leaf ? "Note" : branch.name}
              className="fade-in paper absolute inset-x-2 bottom-2 z-20 flex flex-col overflow-hidden rounded-3xl border border-border bg-[var(--sheet)] text-foreground shadow-2xl lg:inset-x-auto lg:bottom-auto lg:right-4 lg:top-[84px] lg:max-h-[calc(100%-10rem)] lg:w-[340px]"
              style={isWide ? undefined : { height: CARD.phoneHeight - 16 }}
            >
              <div className="flex items-center gap-2 py-2 pl-5 pr-2">
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-full"
                  style={{ background: TOPIC_COLORS[branch.name] }}
                />
                {leaf ? (
                  <button
                    type="button"
                    onClick={() => setPicked({ branch: branch.name })}
                    className="min-h-11 cursor-pointer text-[15px] font-medium underline-offset-4 hover:underline"
                  >
                    All in {branch.name}
                  </button>
                ) : (
                  <h2 className="text-[15px] font-medium">
                    {branch.name}{" "}
                    <span className="font-normal text-text-muted">{branch.leaves.length}</span>
                  </h2>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="ml-auto size-11"
                  aria-label="Close"
                  onClick={() => setPicked(null)}
                >
                  <X />
                </Button>
              </div>
              <div
                tabIndex={0}
                role="region"
                aria-label={leaf ? "This note" : `${branch.name} items`}
                className="min-h-0 flex-1 overflow-y-auto border-t border-border-subtle"
              >
                <ul className="divide-y divide-border-subtle">
                  {(leaf ? [leaf] : branch.leaves).map(item)}
                </ul>
                {linked.length > 0 ? (
                  <div className="border-t border-border-subtle px-3 pb-3 pt-4">
                    <h3 className="px-2 text-[13px] text-text-muted">Shares words with</h3>
                    <ul className="mt-1">
                      {linked.map((d) => (
                        <li key={d.id}>
                          <button
                            type="button"
                            onClick={() =>
                              setPicked({ branch: branches[d.topic]!.name, leafId: d.id })
                            }
                            className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-2xl px-2 py-2 text-left text-[14px] transition-colors duration-150 hover:bg-surface-2"
                          >
                            <span
                              aria-hidden="true"
                              className="size-2 shrink-0 rounded-full"
                              style={{ background: TOPIC_COLORS[branches[d.topic]!.name] }}
                            />
                            <span className="line-clamp-2 min-w-0 break-words">{d.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
              <div className="border-t border-border-subtle p-3 max-lg:pr-16">
                <Button asChild variant="outline" className="h-11 w-full">
                  <Link
                    to="/chat"
                    state={{
                      chatDraft: leaf
                        ? `About "${leaf.label.slice(0, 200)}": `
                        : `Use what you remember about my ${branch.name.toLowerCase()} to `,
                    }}
                  >
                    Ask in AI Chat
                  </Link>
                </Button>
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <div className="space-y-6">
          {header}
          {memories.isError ? (
            <p className="text-sm text-danger">Couldn't load your memories. Try refreshing.</p>
          ) : total === 0 ? (
            <p className="text-sm text-text-muted">
              {memories.isLoading ? "Loading…" : "Nothing here yet. Add your first note."}
            </p>
          ) : q && found === 0 ? (
            <p className="text-sm text-text-muted">No note contains that.</p>
          ) : (
            <ul className="divide-y divide-border-subtle overflow-hidden rounded-3xl bg-surface">
              {memories.data?.filter((m) => matches(m.content)).map((m) => row(m.id))}
              {documents.filter((d) => matches(d.label)).map(item)}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

function DocumentRow({ name }: { name: string }) {
  return (
    <li className="flex items-center gap-3 px-5 py-4">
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
  deleting,
  onDelete,
}: {
  id: string;
  content: string;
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
    <li className="flex items-start justify-between gap-3 py-3 pl-5 pr-3">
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
