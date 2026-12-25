import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNow } from "date-fns";
import type { LucideIcon } from "lucide-react";
import { Check, Loader2 } from "lucide-react";
import { formatEstimate, type CreditEstimate } from "@/lib/credits";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { SectionLabel } from "@/components/app/primitives";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { listStudioCreations } from "@/lib/server/ai/history";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { platforms, type Platform, type PlatformId } from "@/lib/creator-data";

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string | undefined;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label className="text-[13px] font-medium text-foreground">{label}</Label>
      {children}
      {hint ? <p className="text-[12px] text-text-muted">{hint}</p> : null}
    </div>
  );
}

/** Small pill row used for enumerated choices (aspect ratio, style, duration). */
export function ChipGroup({
  options,
  value,
  onChange,
  disabled,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          disabled={disabled}
          onClick={() => onChange(o)}
          aria-pressed={value === o}
          className={cn(
            "h-9 cursor-pointer rounded-xl px-3 text-[13px] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11",
            value === o
              ? "bg-accent-tint font-medium text-foreground shadow-[inset_0_0_0_1px_var(--accent-brand)]"
              : "bg-surface-2 text-text-muted hover:bg-surface-3 hover:text-foreground",
          )}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

export function PlatformPicker({
  value,
  onChange,
}: {
  value: PlatformId;
  onChange: (v: PlatformId) => void;
}) {
  return (
    <Field label={`Platform: ${platforms.find((p) => p.id === value)?.label ?? ""}`}>
      <div className="grid grid-cols-5 gap-1 rounded-2xl bg-surface-2 p-1">
        {platforms.map((p) => (
          <Tooltip key={p.id}>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => onChange(p.id)}
                aria-pressed={value === p.id}
                aria-label={p.label}
                className="grid h-11 cursor-pointer place-items-center rounded-xl text-text-muted transition-colors duration-150 hover:text-foreground aria-pressed:bg-accent-tint aria-pressed:text-accent-brand"
              >
                <p.icon className="size-[18px]" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{p.label}</TooltipContent>
          </Tooltip>
        ))}
      </div>
    </Field>
  );
}

/** Rarely changed options, one click away. */
export function MoreOptions({ children }: { children: ReactNode }) {
  // Rendered only in the browser: a tall panel has room to show everything.
  const roomy = window.matchMedia("(min-width: 1024px) and (min-height: 860px)").matches;
  return (
    <Accordion type="single" collapsible {...(roomy ? { defaultValue: "more" } : {})}>
      <AccordionItem value="more" className="border-none">
        <AccordionTrigger className="h-11 py-0 text-[13px] text-text-muted hover:text-foreground hover:no-underline">
          More options
        </AccordionTrigger>
        <AccordionContent className="space-y-5 px-0.5 pb-1 pt-2">{children}</AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

/**
 * The one place each studio starts: what you are making, what it costs, Generate.
 * `summary` repeats the chosen options, so they are visible when the panel is not.
 */
export function Composer({
  children,
  summary,
  cost,
  available,
  busy,
  disabled,
  action = "Generate",
  onGenerate,
}: {
  children: ReactNode;
  summary: string[];
  cost: CreditEstimate;
  available: number | undefined;
  busy: boolean;
  disabled: boolean;
  action?: string;
  onGenerate: () => void;
}) {
  return (
    <div>
      <form
        className="glass rounded-3xl p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          onGenerate();
        }}
      >
        {children}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <p className="min-w-0 text-[13px] text-text-muted">{summary.join(" · ")}</p>
          <div className="ml-auto flex items-center gap-3">
            <CostHint cost={cost} available={available} />
            <Button
              type="submit"
              size="lg"
              title={formatEstimate(cost)}
              disabled={busy || disabled || (available ?? cost.typical) < cost.typical}
            >
              {busy ? <Loader2 className="animate-spin" /> : null}
              {busy ? "Generating…" : action}
            </Button>
          </div>
        </div>
      </form>
      <AiNotice className="mt-3 px-1" />
    </div>
  );
}

/** Your latest work in this studio. Shows nothing until there is some. */
export function RecentWork({
  feature,
  operations,
  title,
}: {
  feature: "script-studio" | "image-studio" | "thumbnail-studio";
  operations: string[];
  title: string;
}) {
  const listFn = useServerFn(listStudioCreations);
  const { data = [] } = useQuery({
    queryKey: ["library-generations", feature, "recent"],
    queryFn: () => listFn({ data: { feature, operations, limit: 4 } }),
  });
  if (data.length === 0) return null;
  return (
    <section>
      <SectionLabel
        aside={
          <Link to="/library" className="text-[13px] text-text-muted hover:text-foreground">
            Open Library
          </Link>
        }
      >
        {title}
      </SectionLabel>
      <ul className="grid gap-3 sm:grid-cols-2">
        {data.map((row) => {
          const input = row.input as { topic?: string; prompt?: string } | null;
          const cover = row.assets[0]?.url;
          return (
            <li key={row.id}>
              <Link
                to={`/${feature}`}
                search={{ reedit: row.id }}
                className="flex h-full min-h-16 items-center gap-3 rounded-2xl bg-surface p-3 transition-colors hover:bg-surface-3"
              >
                {cover ? (
                  <img src={cover} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
                ) : null}
                <span className="min-w-0">
                  <span className="line-clamp-1 text-[14px] text-foreground">
                    {input?.topic || input?.prompt || "Untitled"}
                  </span>
                  <span className="text-[12px] text-text-muted">
                    {formatDistanceToNow(new Date(row.createdAt), { addSuffix: true })}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePlatform(initial: PlatformId = "youtube") {
  const [id, setId] = useState<PlatformId>(initial);
  const platform = platforms.find((p) => p.id === id) as Platform;
  return { id, setId, platform };
}

/** What works on the chosen platform. */
export function PlatformTips({ platform }: { platform: Platform }) {
  const rows: [string, string][] = [
    ["Hook", platform.hook],
    ["Tone", platform.tone],
    ["Caption", platform.caption],
    ["Call to action", platform.cta],
    ["Shapes", platform.aspectRatios.join(", ")],
    ["Final file", platform.outputFormat],
  ];
  return (
    <section>
      <SectionLabel>What works on {platform.label}</SectionLabel>
      <div className="rounded-3xl bg-surface p-5">
        <p className="text-[14px] text-foreground">{platform.recommendation}</p>
        <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt className="text-[12px] text-text-muted">{k}</dt>
              <dd className="mt-0.5 text-[14px] leading-relaxed text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function RecommendedBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border border-accent-brand/30 bg-accent-tint px-2 py-0.5 text-[12px] text-accent-brand",
        className,
      )}
    >
      AI recommended
    </span>
  );
}

/** A selectable generated option (script / image / thumbnail variation). */
export function OptionCard({
  label,
  title,
  recommended,
  selected,
  onSelect,
  meta,
  children,
  footer,
}: {
  label: string;
  title?: string;
  recommended?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  meta?: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative isolate flex flex-col rounded-3xl bg-surface p-4 text-left transition-[background-color,box-shadow] duration-150",
        onSelect && "hover:bg-surface-3",
        selected && "shadow-[inset_0_0_0_2px_var(--accent-brand)]",
      )}
    >
      <div className="mb-3 flex min-h-5 items-center justify-between gap-2">
        {onSelect ? (
          // The button's click area covers the whole card; other controls sit above it.
          <button
            type="button"
            onClick={onSelect}
            aria-pressed={selected}
            className="cursor-pointer text-[13px] text-text-muted outline-none after:absolute after:inset-0 after:z-10 after:rounded-3xl focus-visible:after:shadow-[inset_0_0_0_2px_var(--ring)]"
          >
            {label}
          </button>
        ) : (
          <span className="text-[13px] text-text-muted">{label}</span>
        )}
        <div className="flex items-center gap-2">
          {recommended ? <RecommendedBadge /> : null}
          {selected ? (
            <span className="grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
              <Check className="size-3" aria-hidden="true" />
            </span>
          ) : null}
        </div>
      </div>
      {title ? <p className="text-[14px] font-medium text-foreground">{title}</p> : null}
      {children}
      {meta ? <p className="mt-3 text-[12px] text-text-muted">{meta}</p> : null}
      {footer ? <div className="relative z-20 mt-4">{footer}</div> : null}
    </div>
  );
}

/** Contextual "what next" actions attached to any generated asset. */
export function ContextActions({
  actions,
  className,
}: {
  actions: { label: string; icon: LucideIcon; onClick?: () => void }[];
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {actions.map((a) => (
        <button
          key={a.label}
          type="button"
          onClick={a.onClick}
          className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-surface-2 px-3.5 text-[13px] text-foreground transition-colors duration-150 hover:bg-surface-3 pointer-coarse:min-h-11"
        >
          <a.icon className="size-3.5" />
          {a.label}
        </button>
      ))}
    </div>
  );
}

export type StateTone = "neutral" | "accent" | "success" | "warning" | "danger";

const toneClass: Record<StateTone, string> = {
  neutral: "border-border bg-surface-2 text-text-muted",
  accent: "border-accent-brand/30 bg-accent-tint text-accent-brand",
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  danger: "border-danger/30 bg-danger/10 text-danger",
};

export function StatusPill({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: StateTone | undefined;
  className?: string | undefined;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-[12px]",
        toneClass[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/**
 * Quiet unless it matters: says something only when there aren't enough credits.
 * The price itself is on the button (hover) and in Help.
 */
export function CostHint({
  cost,
  available,
}: {
  cost: CreditEstimate;
  available?: number | undefined;
}) {
  if (available === undefined || available >= cost.typical) return null;
  return (
    <Link to="/ai-usage" className="text-[13px] text-danger underline underline-offset-3">
      Not enough credits left today
    </Link>
  );
}

/** Shown where people start an AI task: the result is AI-made and needs a check. */
export function AiNotice({ className }: { className?: string }) {
  return (
    <p className={cn("text-[12px] text-text-muted", className)}>
      AI can make mistakes. Check results before you use them. What you send goes to{" "}
      <a
        href="/privacy#ai"
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2 hover:text-foreground"
      >
        our AI providers
      </a>
      .
    </p>
  );
}

/** On until someone turns it off: India's rules ask for a visible label on pictures that look real. */
export function AiLabelSwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="mt-auto flex min-h-11 items-center justify-between gap-3 pb-5 text-[13px] font-medium">
      <span>
        Print "AI-generated" on it
        <span className="block font-normal text-text-muted">
          Keep this on if the picture could pass for real. The file always carries a hidden AI mark.
        </span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

export function GeneratingState({ label, waiting }: { label: string; waiting: boolean }) {
  return (
    <div
      role="status"
      className="flex items-center gap-2.5 rounded-2xl bg-surface px-4 py-3 text-[14px] text-text-muted"
    >
      <Loader2 className="size-4 shrink-0 animate-spin text-accent-brand" />
      <span>
        {label}…{waiting ? " The AI is busy, so you're in line. It starts by itself." : null}
      </span>
    </div>
  );
}

/** Skeleton block for loading placeholders. */
export function WireLine({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-2xl bg-surface-3", className)} />;
}
