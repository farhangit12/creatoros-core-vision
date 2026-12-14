import { useNavigate } from "@tanstack/react-router";
import { useId, useMemo, useState } from "react";
import { ArrowRight, CornerDownLeft, Search, Undo2 } from "lucide-react";
import { rankTargets, type PanelId, type Target } from "@/lib/intent";

const IDLE_HINTS = ["Write a script", "Make a thumbnail", "Plan content", "Check credits"];

/**
 * The home command bar. Typing shows the best places to jump to; the best match
 * also brings its dashboard panel to the front (and says so, with an undo).
 * Matching is local (see lib/intent): no AI call and no credits are used.
 */
export function HomeCommandBar({
  onPanel,
  moved,
  onReset,
}: {
  onPanel: (panel: PanelId | undefined) => void;
  moved: boolean;
  onReset: () => void;
}) {
  const navigate = useNavigate();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  const results = useMemo(() => rankTargets(query), [query]);
  const open = focused && query.trim().length > 0;

  const update = (value: string) => {
    setQuery(value);
    setActive(0);
    onPanel(rankTargets(value)[0]?.panel);
  };
  const go = (t: Target) => {
    void navigate({ to: t.to as never });
  };

  return (
    <div className="relative">
      <div className="cmd-glow rounded-[22px]" data-focus={focused ? "true" : "false"}>
        <div className="relative flex items-center gap-3 rounded-[21px] border border-border bg-surface px-5">
          <Search className="size-[18px] shrink-0 text-text-subtle" aria-hidden="true" />
          <input
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
            aria-autocomplete="list"
            aria-label="Tell CreatorOS what you want to do"
            autoComplete="off"
            spellCheck={false}
            value={query}
            placeholder="Tell CreatorOS what to do…"
            onChange={(e) => update(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter" && results[active]) {
                e.preventDefault();
                go(results[active]);
              } else if (e.key === "Escape") {
                update("");
              }
            }}
            className="h-16 min-w-0 flex-1 bg-transparent text-[17px] text-foreground outline-none placeholder:text-text-subtle"
          />
          <kbd className="hidden rounded-md border border-border bg-surface-2 px-2 py-1 font-mono text-[11px] text-text-subtle sm:block">
            ⌘K
          </kbd>
        </div>
      </div>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Suggestions"
          className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-border bg-popover p-1.5 shadow-modal"
        >
          {results.length === 0 ? (
            <li role="presentation" className="px-3 py-4 text-sm text-text-muted">
              Nothing matches yet. Try “script”, “thumbnail”, “plan” or “credits”.
            </li>
          ) : (
            results.map((t, i) => (
              <li
                key={t.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(t);
                }}
                onMouseEnter={() => setActive(i)}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 aria-selected:bg-accent-tint"
              >
                <ArrowRight className="size-4 shrink-0 text-accent-brand" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-[14px] font-medium text-foreground">{t.label}</span>
                  <span className="block truncate text-[12px] text-text-subtle">{t.hint}</span>
                </span>
                {i === active && (
                  <CornerDownLeft
                    className="ml-auto size-3.5 text-text-subtle"
                    aria-hidden="true"
                  />
                )}
              </li>
            ))
          )}
        </ul>
      )}

      <div className="mt-3 flex min-h-8 flex-wrap items-center gap-2 text-[13px] text-text-subtle">
        {moved ? (
          <>
            <span role="status">Your home is rearranged for this.</span>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                onReset();
              }}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 text-text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Undo2 className="size-3.5" aria-hidden="true" /> Undo
            </button>
          </>
        ) : (
          IDLE_HINTS.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => update(h)}
              className="min-h-8 cursor-pointer rounded-full border border-border-subtle px-3 text-text-muted transition-colors hover:border-border hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {h}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
