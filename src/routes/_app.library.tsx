import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  FileText,
  GalleryThumbnails,
  Image as ImageIcon,
  Library as LibraryIcon,
  MessagesSquare,
  PencilLine,
  Search,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { EmptyState, PageHeader } from "@/components/app/primitives";
import { WireLine } from "@/components/app/studio-kit";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { ScriptOption } from "@/lib/ai/types";
import {
  arrange,
  loadLibrary,
  STUDIO_OF,
  type LibraryItem,
  type LibraryKind,
  type LibrarySort,
} from "@/lib/library";
import { clearConversations, deleteConversation } from "@/lib/server/ai/chat";
import { clearStudioCreations } from "@/lib/server/ai/history";
import { deleteGeneration } from "@/lib/server/ai/ai-usage";

export const Route = createFileRoute("/_app/library")({
  head: () => ({
    meta: [
      { title: "Library — CreatorOS AI" },
      { name: "description", content: "Every script, image, thumbnail and chat you've created." },
      { property: "og:title", content: "Library — CreatorOS AI" },
      {
        property: "og:description",
        content: "Every script, image, thumbnail and chat you've created.",
      },
    ],
  }),
  component: LibraryPage,
});

const KEY = ["library"] as const;
const kinds: Record<LibraryKind, { one: string; many: string; icon: LucideIcon }> = {
  chat: { one: "Chat", many: "Chats", icon: MessagesSquare },
  script: { one: "Script", many: "Scripts", icon: FileText },
  image: { one: "Image", many: "Images", icon: ImageIcon },
  thumbnail: { one: "Thumbnail", many: "Thumbnails", icon: GalleryThumbnails },
};
const tabs = ["all", "chat", "script", "image", "thumbnail"] as const;
type Tab = (typeof tabs)[number];
const tabName = (tab: Tab) => (tab === "all" ? "All" : kinds[tab].many);

function LibraryPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: items, isError, refetch } = useQuery({ queryKey: KEY, queryFn: loadLibrary });
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<LibrarySort>("newest");
  const [opened, setOpened] = useState<LibraryItem | null>(null);
  const [removing, setRemoving] = useState<LibraryItem | null>(null);
  const [clearing, setClearing] = useState<LibraryKind | null>(null);

  const counts = useMemo(() => {
    const count: Record<Tab, number> = { all: 0, chat: 0, script: 0, image: 0, thumbnail: 0 };
    for (const item of items ?? []) {
      count.all++;
      count[item.kind]++;
    }
    return count;
  }, [items]);
  const groups = useMemo(
    () => arrange(items ?? [], { kind: tab, query, sort }),
    [items, tab, query, sort],
  );

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: KEY });
    void queryClient.invalidateQueries({ queryKey: ["ai-chat-conversations"] });
  };
  const deleteConversationFn = useServerFn(deleteConversation);
  const deleteGenerationFn = useServerFn(deleteGeneration);
  const removeMutation = useMutation({
    mutationFn: async (item: LibraryItem) => {
      if (item.kind === "chat") await deleteConversationFn({ data: { conversationId: item.id } });
      else await deleteGenerationFn({ data: { generationId: item.id } });
    },
    onSuccess: (_result, item) => {
      refresh();
      toast.success(`${kinds[item.kind].one} deleted`);
      setRemoving(null);
    },
    onError: () => toast.error("Couldn't delete that. Try again."),
  });
  const clearConversationsFn = useServerFn(clearConversations);
  const clearStudioCreationsFn = useServerFn(clearStudioCreations);
  const clearMutation = useMutation({
    mutationFn: async (kind: LibraryKind) => {
      if (kind === "chat") return void (await clearConversationsFn());
      const { feature, operations } = STUDIO_OF[kind];
      await clearStudioCreationsFn({ data: { feature, operations: [...operations] } });
    },
    onSuccess: (_result, kind) => {
      refresh();
      toast.success(`All ${kinds[kind].many.toLowerCase()} deleted`);
      setClearing(null);
    },
    onError: () => toast.error("Couldn't delete them all. Try again."),
  });

  const open = (item: LibraryItem) =>
    item.kind === "chat"
      ? void navigate({ to: "/chat", search: { conversationId: item.id } })
      : setOpened(item);
  const edit = (item: LibraryItem) => {
    if (item.kind === "chat") return;
    const to = `/${STUDIO_OF[item.kind].feature}` as "/script-studio";
    void navigate({ to, search: { reedit: item.id } });
  };
  const actions = (item: LibraryItem) => (
    <div className="flex shrink-0 items-center">
      {item.kind === "chat" ? null : (
        <Button
          variant="ghost"
          size="icon"
          className="text-text-muted hover:text-foreground"
          onClick={() => edit(item)}
          aria-label={`Edit ${item.title} again`}
        >
          <PencilLine className="size-4" />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        className="text-text-muted hover:text-danger"
        onClick={() => setRemoving(item)}
        aria-label={`Delete ${item.title}`}
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
  const about = (item: LibraryItem) =>
    [
      kinds[item.kind].one,
      item.platform,
      item.at.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    ]
      .filter(Boolean)
      .join(", ");
  const pictures = tab === "image" || tab === "thumbnail";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Library"
        description="Everything you have made, in one place."
        actions={
          tab !== "all" && counts[tab] > 0 ? (
            <Button
              variant="ghost"
              className="text-text-muted hover:text-danger"
              onClick={() => setClearing(tab)}
            >
              Delete all {tabName(tab).toLowerCase()}
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div
          role="group"
          aria-label="Show"
          className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 [scrollbar-width:none] max-lg:order-last max-lg:w-full"
        >
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
              className="flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4 text-[14px] text-text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-foreground aria-pressed:bg-accent-tint aria-pressed:font-medium aria-pressed:text-foreground"
            >
              {tabName(t)}
              <span className="text-[13px] font-normal tabular-nums text-text-muted">
                {counts[t]}
              </span>
            </button>
          ))}
        </div>
        <label className="relative min-w-0 grow lg:ml-auto lg:max-w-[260px]">
          <span className="sr-only">Search your library</span>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
            className="h-11 w-full rounded-full border border-border bg-surface pl-10 pr-4 text-[14px] text-foreground placeholder:text-text-muted"
          />
        </label>
        <Select value={sort} onValueChange={(value) => setSort(value as LibrarySort)}>
          <SelectTrigger aria-label="Sort" className="h-11 w-[116px] rounded-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest</SelectItem>
            <SelectItem value="oldest">Oldest</SelectItem>
            <SelectItem value="name">Name</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isError && !items ? (
        <EmptyState
          icon={LibraryIcon}
          title="Couldn't load your library"
          description="Nothing is lost. Check your connection and try again."
          action={
            <Button variant="outline" onClick={() => void refetch()}>
              Try again
            </Button>
          }
        />
      ) : !items ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <WireLine key={i} className="h-16 w-full rounded-2xl" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <EmptyState
          icon={tab === "all" ? LibraryIcon : kinds[tab].icon}
          title={
            query ? "No match" : `No ${tab === "all" ? "work" : tabName(tab).toLowerCase()} yet`
          }
          description={
            query
              ? "Try other words, or look under All."
              : "What you make with AI is kept here by itself."
          }
        />
      ) : (
        <div className="space-y-7">
          {groups.map((group) => (
            <section key={group.name || "all"} aria-label={group.name || "By name"}>
              {group.name ? (
                <h2 className="mb-2 text-[14px] font-medium text-text-muted">{group.name}</h2>
              ) : null}
              {pictures ? (
                <ul className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 xl:grid-cols-4">
                  {group.items.map((item) => (
                    <li key={item.id} className="min-w-0">
                      <button
                        type="button"
                        onClick={() => open(item)}
                        aria-label={`Open ${item.title}`}
                        className="block aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-2xl bg-surface-2"
                      >
                        <Cover item={item} />
                      </button>
                      <div className="mt-1.5 flex items-center gap-1 pl-1">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-medium">
                            {item.title}
                          </span>
                          <span className="block truncate text-[13px] text-text-muted">
                            {about(item)}
                          </span>
                        </span>
                        {actions(item)}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="divide-y divide-border-subtle overflow-hidden rounded-3xl bg-surface">
                  {group.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-2 pr-2">
                      <button
                        type="button"
                        onClick={() => open(item)}
                        className="flex min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-3.5 py-2 pl-3 text-left transition-colors duration-150 hover:bg-surface-2 sm:pl-4"
                      >
                        <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-2 text-text-muted">
                          <Cover item={item} />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[14px] font-medium">
                            {item.title}
                          </span>
                          <span className="block text-[13px] text-text-muted">{about(item)}</span>
                        </span>
                      </button>
                      {actions(item)}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}

      <Confirm
        open={!!removing}
        title={`Delete this ${removing ? kinds[removing.kind].one.toLowerCase() : "item"}?`}
        description={`"${removing?.title}" and everything in it will be permanently removed. This can't be undone.`}
        action="Delete"
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && removeMutation.mutate(removing)}
      />
      <Confirm
        open={!!clearing}
        title={`Delete all ${clearing ? tabName(clearing).toLowerCase() : ""}?`}
        description={`All ${clearing ? counts[clearing] : 0} will be permanently removed. This can't be undone.`}
        action="Delete all"
        onClose={() => setClearing(null)}
        onConfirm={() => clearing && clearMutation.mutate(clearing)}
      />

      <Sheet open={!!opened} onOpenChange={(o) => !o && setOpened(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{opened?.title}</SheetTitle>
            <SheetDescription>{opened ? about(opened) : null}</SheetDescription>
          </SheetHeader>
          {opened ? (
            <>
              <Button className="mt-5" onClick={() => edit(opened)}>
                <PencilLine /> Edit again
              </Button>
              {opened.kind === "script" ? (
                <Script
                  options={((opened.output as ScriptOption[] | null) ?? []).filter(Boolean)}
                />
              ) : (
                <div className="mt-6 grid grid-cols-2 gap-3 only:grid-cols-1">
                  {opened.pictures.map((p) => (
                    <img
                      key={p.id}
                      src={p.url}
                      alt=""
                      className="w-full rounded-2xl object-cover"
                    />
                  ))}
                </div>
              )}
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Cover({ item }: { item: LibraryItem }) {
  const url = item.pictures[0]?.url;
  const Icon = kinds[item.kind].icon;
  return url ? (
    <img src={url} alt="" loading="lazy" className="size-full object-cover" />
  ) : (
    <span className="grid size-full place-items-center text-text-muted">
      <Icon className="size-[18px]" aria-hidden="true" />
    </span>
  );
}

function Script({ options }: { options: ScriptOption[] }) {
  return (
    <div className="mt-6 space-y-6">
      {options.map((option) => (
        <div key={option.key}>
          <p className="text-[13px] text-text-muted">{option.label}</p>
          <div className="mt-2 space-y-4">
            {option.sections.map((s) => (
              <div key={s.id}>
                <p className="text-[13px] text-text-muted">{s.label}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Confirm({
  open,
  title,
  description,
  action,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  action: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
