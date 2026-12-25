import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  MessagesSquare,
  FileText,
  Image as ImageIcon,
  GalleryThumbnails,
  Bot,
  X,
  type LucideIcon,
} from "lucide-react";
import { PageHeader, SectionLabel } from "@/components/app/primitives";
import { StatusPill, type StateTone } from "@/components/app/studio-kit";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { resetTimeHere } from "@/lib/daily-reset";
import { getUsageSummary, listGenerations } from "@/lib/server/ai/ai-usage";
import { getCreditBalance } from "@/lib/server/credits";
import { planOf } from "@/lib/credits";
import { formatCostMicros } from "@/lib/ai/cost";

export const Route = createFileRoute("/_app/ai-usage")({
  head: () => ({
    meta: [
      { title: "AI Usage & Credits — CreatorOS AI" },
      {
        name: "description",
        content: "Track AI generation activity in CreatorOS AI.",
      },
      { property: "og:title", content: "AI Usage & Credits — CreatorOS AI" },
      {
        property: "og:description",
        content: "Generation history and usage by feature.",
      },
    ],
  }),
  component: AiUsagePage,
});

const FEATURE_ORDER = [
  "chat",
  "script-studio",
  "image-studio",
  "thumbnail-studio",
  "agents",
] as const;

const FEATURE_META: Record<(typeof FEATURE_ORDER)[number], { label: string; icon: LucideIcon }> = {
  chat: { label: "Chat & ideation", icon: MessagesSquare },
  "script-studio": { label: "Script generation", icon: FileText },
  "image-studio": { label: "Image generation", icon: ImageIcon },
  "thumbnail-studio": { label: "Thumbnail generation", icon: GalleryThumbnails },
  agents: { label: "Agent runs", icon: Bot },
};

const featureLabels: Record<string, string> = Object.fromEntries(
  FEATURE_ORDER.map((f) => [f, FEATURE_META[f].label]),
);

function countForFeature(byFeature: { feature: string; count: number }[], feature: string): number {
  return byFeature.find((b) => b.feature === feature)?.count ?? 0;
}

const STATUS_META: Record<string, { label: string; tone: StateTone }> = {
  completed: { label: "Completed", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  failed: { label: "Failed", tone: "danger" },
};

function formatGenerationTimestamp(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();
  const time = date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  if (isToday) return `Today · ${time}`;
  if (isYesterday) return `Yesterday · ${time}`;
  return `${date.toLocaleDateString(undefined, { month: "short", day: "numeric" })} · ${time}`;
}

const SURFACE_LIMIT = 6;
const MAX_ROWS = 200;

type GenerationRow = Awaited<ReturnType<typeof listGenerations>>[number];

function GenerationTable({ rows, emptyMessage }: { rows: GenerationRow[]; emptyMessage: string }) {
  return (
    <div className="overflow-hidden rounded-3xl bg-surface">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="AI generations">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-border-subtle text-text-muted">
              <th className="px-5 py-3 font-normal">Feature</th>
              <th className="px-5 py-3 font-normal">Status</th>
              <th className="px-5 py-3 font-normal">Model</th>
              <th className="px-5 py-3 font-normal">Tokens</th>
              <th className="px-5 py-3 font-normal">Est. cost</th>
              <th className="px-5 py-3 font-normal">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-6 text-center text-[12px] text-text-muted">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((g) => {
                const statusMeta = STATUS_META[g.status] ?? {
                  label: g.status,
                  tone: "neutral" as StateTone,
                };
                return (
                  <tr key={g.id}>
                    <td className="px-5 py-3 text-foreground">
                      {featureLabels[g.feature] ?? g.feature}
                    </td>
                    <td className="px-5 py-3">
                      <StatusPill tone={statusMeta.tone}>{statusMeta.label}</StatusPill>
                    </td>
                    <td className="px-5 py-3 text-text-muted">{g.model}</td>
                    <td className="px-5 py-3 font-mono text-foreground">{g.totalTokens ?? 0}</td>
                    <td className="px-5 py-3 font-mono text-text-muted">
                      {formatCostMicros(g.costMicros)}
                    </td>
                    <td className="px-5 py-3 text-[12px] text-text-muted">
                      {formatGenerationTimestamp(g.createdAt)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AiUsagePage() {
  const listGenerationsFn = useServerFn(listGenerations);
  const getUsageSummaryFn = useServerFn(getUsageSummary);

  const { data: generations = [] } = useQuery({
    queryKey: ["ai-usage-generations"],
    queryFn: () => listGenerationsFn({ data: { limit: MAX_ROWS } }),
  });

  const [viewAllOpen, setViewAllOpen] = useState(false);

  const { data: summary } = useQuery({
    queryKey: ["ai-usage-summary"],
    queryFn: () => getUsageSummaryFn(),
  });

  const getCreditBalanceFn = useServerFn(getCreditBalance);
  const { data: creditAccount } = useQuery({
    queryKey: ["credit-balance"],
    queryFn: () => getCreditBalanceFn(),
  });
  const creditPlan = creditAccount ? planOf(creditAccount.planId) : undefined;

  const [activeFeature, setActiveFeature] = useState<(typeof FEATURE_ORDER)[number] | null>(null);

  const categories = useMemo(() => {
    const byFeature = summary?.byFeature ?? [];
    return FEATURE_ORDER.map((feature) => ({
      feature,
      label: FEATURE_META[feature].label,
      icon: FEATURE_META[feature].icon,
      value: countForFeature(byFeature, feature),
    }));
  }, [summary]);

  const filteredGenerations = useMemo(
    () => (activeFeature ? generations.filter((g) => g.feature === activeFeature) : generations),
    [generations, activeFeature],
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="AI Usage & Credits"
        description="What you have made with AI, and the credits you have left."
        actions={
          <Button asChild size="sm" variant="outline">
            <Link to="/billing">Billing</Link>
          </Button>
        }
      />

      <section className="grid rounded-3xl bg-surface md:grid-cols-[2fr_3fr]">
        <div className="flex flex-col justify-between p-6">
          <div>
            <h2 className="text-[13px] text-text-muted">Credits left</h2>
            {creditAccount && creditPlan ? (
              <>
                <p className="mt-3 text-[32px] tabular-nums leading-none tracking-[-0.03em] text-foreground">
                  {creditPlan.monthlyCredits === null
                    ? "Unlimited"
                    : creditAccount.balance.toLocaleString()}
                </p>
                <p className="mt-2 text-[13px] text-text-muted">
                  {creditPlan.name} plan · renews{" "}
                  {new Date(creditAccount.renewsAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </p>
                <p className="mt-4 text-[13px] tabular-nums text-text-muted">
                  Today: {creditAccount.spentToday} of {creditAccount.dailyCredits} credits used.
                  More unlock at {resetTimeHere()}, your time.
                  {creditAccount.extraCredits > 0
                    ? ` You also have ${creditAccount.extraCredits.toLocaleString()} extra credits.`
                    : ""}
                </p>
              </>
            ) : (
              <p className="mt-5 text-[15px] font-medium tracking-[-0.02em] text-foreground">
                Loading…
              </p>
            )}
          </div>
          <Button asChild size="sm" variant="outline" className="mt-5 self-start">
            <Link to="/billing">View plans</Link>
          </Button>
        </div>

        <div className="border-t border-border-subtle p-6 md:border-l md:border-t-0">
          <div className="flex items-center gap-2 text-text-muted">
            <h2 className="text-[13px]">Made with AI</h2>
          </div>
          <p className="mt-3 text-[32px] tabular-nums leading-none tracking-[-0.03em] text-foreground">
            {(summary?.totalGenerations ?? generations.length).toLocaleString()}
          </p>
          <p className="mt-2 text-[13px] text-text-muted">
            across Chat, the studios and Agents. 1 credit is 1,000 AI tokens; pictures have a fixed
            price.
          </p>
          <p className="mt-4 border-t border-border-subtle pt-4 text-[13px] text-text-muted">
            <span className="font-mono text-foreground">
              {formatCostMicros(summary?.totalCostMicros)}
            </span>{" "}
            estimated provider cost
            <span className="ml-1.5 text-[12px] text-text-muted">
              (Groq pricing estimated from published rates; Cloudflare image cost is exact)
            </span>
          </p>
        </div>
      </section>

      <section>
        <SectionLabel
          aside={
            activeFeature ? (
              <button
                type="button"
                onClick={() => setActiveFeature(null)}
                className="flex items-center gap-1 text-[12px] text-accent-brand hover:underline"
              >
                <X className="size-3" />
                Clear filter
              </button>
            ) : (
              <span className="text-[12px] text-text-muted">Choose one to filter the history</span>
            )
          }
        >
          By feature
        </SectionLabel>
        <div className="grid grid-cols-2 gap-3 max-sm:[&>:last-child]:col-span-2 lg:grid-cols-5">
          {categories.map((c) => {
            const Icon = c.icon;
            const isActive = activeFeature === c.feature;
            return (
              <button
                key={c.feature}
                type="button"
                onClick={() => setActiveFeature((cur) => (cur === c.feature ? null : c.feature))}
                aria-pressed={isActive}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-3xl bg-surface p-4 text-left transition-colors",
                  isActive
                    ? "bg-accent-tint shadow-[inset_0_0_0_2px_var(--accent-brand)]"
                    : "hover:bg-surface-3",
                )}
              >
                <span
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-2xl bg-surface-2",
                    isActive ? "text-accent-brand" : "text-text-muted",
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <div>
                  <p className="text-[22px] tabular-nums leading-none tracking-[-0.02em] text-foreground">
                    {c.value.toLocaleString()}
                  </p>
                  <p className="mt-1.5 text-[13px] text-text-muted">{c.label}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <SectionLabel
          aside={
            <div className="flex items-center gap-3">
              <span className="text-[12px] text-text-muted">
                {activeFeature ? `Only ${FEATURE_META[activeFeature].label}` : "Newest first"}
              </span>
              {filteredGenerations.length > SURFACE_LIMIT ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-[12px] font-normal text-text-muted hover:text-foreground"
                  onClick={() => setViewAllOpen(true)}
                >
                  View all ({filteredGenerations.length})
                </Button>
              ) : null}
            </div>
          }
        >
          Generation history
        </SectionLabel>
        <GenerationTable
          rows={filteredGenerations.slice(0, SURFACE_LIMIT)}
          emptyMessage={
            generations.length === 0
              ? "No generations yet — try Chat, Script Studio, Image Studio or Thumbnail Studio."
              : `No generations for ${activeFeature ? FEATURE_META[activeFeature].label : "this feature"} yet.`
          }
        />
        {generations.length >= MAX_ROWS ? (
          <p className="mt-4 text-center text-[12px] text-text-muted">
            Showing the most recent {MAX_ROWS} generations.
          </p>
        ) : null}
      </section>

      <Sheet open={viewAllOpen} onOpenChange={setViewAllOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
          <SheetHeader>
            <SheetTitle>
              {activeFeature
                ? `All ${FEATURE_META[activeFeature].label} generations`
                : "All generations"}
            </SheetTitle>
            <SheetDescription>
              Every AI generation in this view, most recent first.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-6">
            <GenerationTable rows={filteredGenerations} emptyMessage="No generations yet." />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
