import { useState, type ReactNode } from "react";
import { Columns2, Expand, Image as ImageIcon, Loader2 } from "lucide-react";
import { SectionLabel } from "@/components/app/primitives";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// eslint-disable-next-line react-refresh/only-export-components
export const CROPS = ["16:9", "1:1", "9:16", "4:5"];

// eslint-disable-next-line react-refresh/only-export-components
export function aspectClass(ratio: string) {
  if (ratio === "9:16") return "aspect-[9/16]";
  if (ratio === "1:1") return "aspect-square";
  if (ratio === "4:5") return "aspect-[4/5]";
  return "aspect-video";
}

const isTall = (ratio: string) => ratio === "9:16" || ratio === "4:5";

/** How results sit in their space. */
// eslint-disable-next-line react-refresh/only-export-components
export function gridClass(count: number, ratio: string) {
  if (count === 1) return isTall(ratio) ? "grid max-w-[300px] gap-4" : "grid max-w-[860px] gap-4";
  if (count === 2) return "grid grid-cols-2 gap-4";
  return isTall(ratio) ? "grid grid-cols-2 gap-4 lg:grid-cols-4" : "grid grid-cols-2 gap-4";
}

/** One or two pictures share the row with the editor, so no half of the screen stays empty. */
// eslint-disable-next-line react-refresh/only-export-components
export function studioSplit(count: number, ratio: string) {
  if (count === 1)
    return isTall(ratio)
      ? "grid items-start gap-6 xl:grid-cols-[300px_minmax(0,1fr)]"
      : "grid items-start gap-6 xl:grid-cols-[2fr_3fr]";
  if (count === 2 && isTall(ratio)) return "grid items-start gap-6 xl:grid-cols-[2fr_3fr]";
  return "space-y-8";
}

/** A generated picture at the chosen shape. Children sit on top of it. */
export function Frame({
  ratio,
  url,
  filter,
  loading,
  onLoad,
  onExpand,
  fit,
  className,
  children,
}: {
  ratio: string;
  url: string;
  filter?: string;
  loading?: boolean;
  onLoad?: () => void;
  onExpand?: () => void;
  /** Keep a tall picture within one screen. */
  fit?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "group relative w-full overflow-hidden rounded-2xl bg-surface-2",
        aspectClass(ratio),
        fit && isTall(ratio) && "max-w-[320px]",
        className,
      )}
    >
      <ImageIcon className="absolute inset-0 m-auto size-8 text-text-muted/50" aria-hidden="true" />
      <img
        src={url}
        alt=""
        className="absolute inset-0 size-full object-cover"
        style={filter ? { filter } : undefined}
        onLoad={onLoad}
        onError={onLoad}
      />
      {children}
      {loading ? (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/40">
          <Loader2 className="size-5 animate-spin text-white" />
        </div>
      ) : null}
      {onExpand ? (
        <button
          type="button"
          onClick={onExpand}
          aria-label="View full size"
          className="absolute right-2 top-2 z-30 grid size-11 cursor-pointer place-items-center rounded-full bg-black/50 text-white transition-opacity duration-150 hover:bg-black/70 focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
        >
          <Expand className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

/** Results heading, its actions, and the side-by-side comparison. */
export function Results({
  items,
  ratio,
  actions,
  children,
}: {
  items: { id: string; label: string; url: string }[];
  ratio: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [compare, setCompare] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const chosen = items.filter((i) => picked.includes(i.id));
  return (
    <section>
      <SectionLabel
        aside={
          <div className="flex flex-wrap justify-end gap-2">
            {items.length > 1 ? (
              <Button
                variant={compare ? "secondary" : "ghost"}
                aria-pressed={compare}
                onClick={() => {
                  setCompare((c) => !c);
                  setPicked([]);
                }}
              >
                <Columns2 className="size-4" />
                Compare
              </Button>
            ) : null}
            {actions}
          </div>
        }
      >
        Results
      </SectionLabel>
      {compare ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {items.map((i) => (
              <Button
                key={i.id}
                variant={picked.includes(i.id) ? "secondary" : "outline"}
                aria-pressed={picked.includes(i.id)}
                onClick={() =>
                  setPicked((ids) =>
                    ids.includes(i.id) ? ids.filter((x) => x !== i.id) : [...ids.slice(-1), i.id],
                  )
                }
              >
                {i.label}
              </Button>
            ))}
            {chosen.length < 2 ? (
              <p className="text-[13px] text-text-muted">Pick two to see them side by side.</p>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {chosen.map((i) => (
              <figure key={i.id}>
                <Frame ratio={ratio} url={i.url} />
                <figcaption className="mt-2 text-[13px] text-text-muted">{i.label}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      ) : (
        children
      )}
    </section>
  );
}
