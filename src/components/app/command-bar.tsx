import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  CalendarRange,
  CornerDownLeft,
  File as FileIcon,
  FileText,
  FolderKanban,
  GalleryThumbnails,
  Image as ImageIcon,
  LoaderCircle,
  MessagesSquare,
  Brain,
  Search,
  Undo2,
  X,
  type LucideIcon,
} from "lucide-react";
import { searchMyWork, type Found, type FoundKind } from "@/lib/server/search";
import { ModelsButton } from "@/components/app/models-button";
import { briefSummary, readBrief, type Brief } from "@/lib/brief";
import { matchCommand, OPEN_EVENT, openCommandBar, TARGETS } from "@/lib/intent";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** Text the command bar hands to AI Chat. It is only filled in, never sent. */
    chatDraft?: string;
    /** What the words said about the work. The studio fills itself in from it. */
    brief?: Brief;
    /** File name the command bar hands to the Files search box. */
    fileSearch?: string;
    /** The planner item or the memory a search result opens. */
    openId?: string;
  }
}

type Row = {
  key: string;
  icon: LucideIcon;
  label: string;
  hint: string;
  /** The words around what was searched for. */
  snippet?: string;
  /** Shown in "Opened …" with Undo. */
  place: string;
  go: () => void;
};

const FOUND: Record<FoundKind, { icon: LucideIcon; hint: string }> = {
  chat: { icon: MessagesSquare, hint: "Chat" },
  script: { icon: FileText, hint: "Script" },
  image: { icon: ImageIcon, hint: "Image" },
  thumbnail: { icon: GalleryThumbnails, hint: "Thumbnail" },
  project: { icon: FolderKanban, hint: "Project" },
  file: { icon: FileIcon, hint: "File" },
  planner: { icon: CalendarRange, hint: "Planner" },
  memory: { icon: Brain, hint: "AI Memory" },
};

/** What was typed, once the typing pauses: a search for every letter would only be thrown away. */
function usePaused(value: string, ms = 300) {
  const [paused, setPaused] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setPaused(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return paused;
}

/**
 * The one command box: it floats at the bottom of every signed-in page, and is
 * a small button in AI Chat, which has its own box. Matching runs on the device
 * (lib/intent). A sentence such as "write a script
 * about night trains" opens the studio already set up for it (lib/brief). AI is
 * offered only when no command fits, and the words are handed to AI Chat unsent.
 * The same words also search everything the person has made (lib/server/search).
 */
export function CommandBar({
  compact,
  cornered = false,
  home,
  shortcutEnabled,
  panelSpace,
}: {
  /** On Home the bar is the centre of the page; everywhere else it waits at the bottom. */
  home: boolean;
  compact: boolean;
  /** Small button in the corner, clear of long content. */
  cornered?: boolean;
  shortcutEnabled: boolean;
  /** Width of the left panel in px, so the bar centres on the workspace beside it. */
  panelSpace: number;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [moved, setMoved] = useState<{ place: string; from: string } | null>(null);

  const searchFn = useServerFn(searchMyWork);
  const typed = query.trim();
  const { command, brief } = useMemo(() => readBrief(typed), [typed]);
  // "Write a script about night trains" looks for night trains.
  const wanted = (brief?.topic ?? typed).toLowerCase();
  const paused = usePaused(wanted);
  const search = useQuery({
    queryKey: ["search", paused],
    queryFn: () => searchFn({ data: { query: paused } }),
    enabled: open && paused.length >= 2 && paused === wanted,
    staleTime: 30_000,
    retry: false,
    // While a word is being finished, its earlier results stay, so the list does not jump.
    placeholderData: (previous, earlier) =>
      paused.startsWith(String(earlier?.queryKey[1])) ? previous : undefined,
  });
  const found = wanted.startsWith(paused) && paused.length >= 2 ? search.data : undefined;
  useEffect(() => {
    if (search.isError) toast.error("Couldn't search your work. Try again.");
  }, [search.isError]);

  useEffect(() => {
    const show = () => {
      setOpen(true);
      // The compact bar mounts its input on this render, so focus after it.
      requestAnimationFrame(() => inputRef.current?.focus());
    };
    const onKey = (e: KeyboardEvent) => {
      if (!shortcutEnabled || e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      if (document.activeElement === inputRef.current) inputRef.current?.blur();
      else show();
    };
    window.addEventListener(OPEN_EVENT, show);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_EVENT, show);
      window.removeEventListener("keydown", onKey);
    };
  }, [shortcutEnabled]);

  useEffect(() => {
    if (!moved) return;
    const timer = setTimeout(() => setMoved(null), 10_000);
    return () => clearTimeout(timer);
  }, [moved]);

  const rows = useMemo<Row[]>(() => {
    const { targets, sure } = typed
      ? matchCommand(command)
      : { targets: TARGETS.filter((t) => t.to !== pathname), sure: true };
    const list: Row[] = targets.map((t) => {
      const filled = brief && t.to.endsWith("-studio") ? brief : null;
      return {
        key: t.id,
        icon: ArrowRight,
        label: filled ? `${t.label}: ${filled.topic}` : t.label,
        hint: (filled && briefSummary(filled)) || t.hint,
        place: t.hint,
        go: () =>
          void navigate({
            to: t.to,
            ...(t.search ? { search: t.search } : {}),
            ...(filled ? { state: { brief: filled } } : {}),
            ...(brief && t.to === "/chat" ? { state: { chatDraft: typed } } : {}),
          }),
      };
    });
    const openFound = ({ kind, id, title }: Found) => {
      switch (kind) {
        case "chat":
          return navigate({ to: "/chat", search: { conversationId: id } });
        case "script":
        case "image":
        case "thumbnail":
          return navigate({ to: `/${kind}-studio`, search: { reedit: id } });
        case "project":
          return navigate({ to: "/projects/$projectId", params: { projectId: id } });
        case "file":
          return navigate({ to: "/files", state: { fileSearch: title } });
        case "planner":
          return navigate({ to: "/content-planner", state: { openId: id } });
        case "memory":
          return navigate({ to: "/ai-memory", state: { openId: id } });
      }
    };
    const mine = (found ?? []).map((f): Row => ({
      key: `${f.kind}-${f.id}`,
      icon: FOUND[f.kind].icon,
      label: f.title,
      hint: FOUND[f.kind].hint,
      place: f.title,
      // A note's title is already its first words.
      ...(f.snippet && f.snippet !== f.title ? { snippet: f.snippet } : {}),
      go: () => void openFound(f),
    }));
    if (sure) list.push(...mine);
    else list.unshift(...mine);
    if (!sure) {
      list.push({
        key: "ask",
        icon: MessagesSquare,
        label: `Ask AI: “${typed}”`,
        hint: "AI Chat",
        place: "AI Chat",
        go: () => void navigate({ to: "/chat", state: { chatDraft: typed } }),
      });
    }
    return list;
  }, [typed, command, brief, found, navigate, pathname]);

  const close = () => {
    setOpen(false);
    setQuery("");
    setActive(0);
  };
  const choose = (row: Row) => {
    inputRef.current?.blur();
    close();
    setMoved({ place: row.place, from: pathname });
    row.go();
  };
  const move = (index: number) => {
    setActive(index);
    document.getElementById(`${listId}-${index}`)?.scrollIntoView({ block: "nearest" });
  };
  const showUndo = moved && !open && moved.from !== pathname;

  return (
    <>
      {open ? (
        <div
          aria-hidden="true"
          className="fade-in fixed inset-0 z-40 bg-black/50"
          onClick={close}
        />
      ) : null}
      <div
        data-command-bar=""
        style={
          { viewTransitionName: "command-bar", "--panel-space": `${panelSpace}px` } as CSSProperties
        }
        className={cn(
          "pointer-events-none fixed inset-x-3 z-40 mx-auto flex max-w-[640px] flex-col items-center gap-2 lg:left-[var(--panel-space)]",
          // On phones the open box moves to the top, clear of the keyboard.
          open ? "bottom-3 max-md:bottom-auto max-md:top-3 max-md:flex-col-reverse" : "bottom-3",
          home ? "home-bar" : "lg:bottom-5",
        )}
      >
        {home && !open ? <ModelsButton /> : null}
        {showUndo ? (
          <div
            role="status"
            className="pointer-events-auto flex items-center gap-1 rounded-xl bg-popover py-1 pl-4 pr-1 text-[13px] text-text-muted shadow-floating ring-1 ring-border"
          >
            <span className="max-w-[50vw] truncate">Opened {moved.place}</span>
            <button
              type="button"
              onClick={() => {
                setMoved(null);
                router.history.back();
              }}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3 font-medium text-foreground transition-colors hover:bg-surface-2"
            >
              <Undo2 className="size-3.5" aria-hidden="true" /> Undo
            </button>
          </div>
        ) : null}

        {open ? (
          <ul
            id={listId}
            role="listbox"
            aria-label="Suggestions"
            className="command-list pointer-events-auto max-h-[min(420px,50svh)] w-full overflow-y-auto rounded-3xl bg-popover p-2 shadow-modal ring-1 ring-border"
          >
            {rows.map((row, i) => (
              <li
                key={row.key}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(row)}
                onMouseMove={() => setActive(i)}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 text-[14px] text-foreground aria-selected:bg-accent-tint"
              >
                <row.icon className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{row.label}</span>
                  {row.snippet ? (
                    <span className="block truncate text-[13px] text-text-muted">
                      {row.snippet}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-[12px] text-text-muted">{row.hint}</span>
                {i === active ? (
                  <CornerDownLeft
                    className="size-3.5 shrink-0 text-text-muted max-md:hidden"
                    aria-hidden="true"
                  />
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {compact && !open ? (
          <button
            type="button"
            onClick={openCommandBar}
            aria-label="Open command bar"
            className={cn(
              "pointer-events-auto grid size-11 cursor-pointer place-items-center rounded-full bg-popover text-foreground shadow-floating ring-1 ring-border transition-colors hover:bg-surface-2",
              cornered && "fixed bottom-4 right-4 lg:bottom-5",
            )}
          >
            <Search className="size-[18px]" />
          </button>
        ) : (
          <div className="command-box pointer-events-auto relative flex h-[60px] w-full items-center gap-3 rounded-full bg-popover pl-6 pr-2.5">
            {home ? (
              // The workspace grows out of the bar, and shrinks back into it.
              <span
                aria-hidden="true"
                className="absolute inset-0 -z-10 rounded-full"
                style={{ viewTransitionName: "workspace" }}
              />
            ) : null}
            {search.isFetching ? (
              <LoaderCircle
                className="size-[18px] shrink-0 animate-spin text-text-muted"
                aria-hidden="true"
              />
            ) : (
              <Search className="size-[18px] shrink-0 text-text-muted" aria-hidden="true" />
            )}
            <input
              ref={inputRef}
              role="combobox"
              aria-expanded={open}
              aria-controls={open ? listId : undefined}
              aria-activedescendant={open && rows[active] ? `${listId}-${active}` : undefined}
              aria-autocomplete="list"
              aria-label="Tell CreatorOS what to do"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="go"
              maxLength={300}
              value={query}
              placeholder="Write a script about…"
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
              onBlur={close}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  move(Math.min(active + 1, rows.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  move(Math.max(active - 1, 0));
                } else if (e.key === "Enter" && !e.nativeEvent.isComposing && rows[active]) {
                  e.preventDefault();
                  choose(rows[active]);
                } else if (e.key === "Escape") {
                  e.currentTarget.blur();
                }
              }}
              className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-foreground outline-none placeholder:text-text-muted"
            />
            {open ? (
              <button
                type="button"
                aria-label="Close command bar"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  inputRef.current?.blur();
                  close();
                }}
                className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            ) : shortcutEnabled ? (
              <kbd className="mr-2 shrink-0 rounded-md bg-surface-2 px-2 py-1 text-[12px] text-text-muted max-md:hidden">
                Ctrl K
              </kbd>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}
