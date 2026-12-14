import { createFileRoute, Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNow } from "date-fns";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import {
  ArrowUpRight,
  FileText,
  FolderPlus,
  History,
  ImageIcon,
  MessagesSquare,
  Sparkles,
  FolderKanban,
  Trash2,
  Upload,
  Wand2,
  PlayCircle,
} from "lucide-react";
import { EmptyState, SectionLabel } from "@/components/app/primitives";
import { StatusPill, WireLine, type StateTone } from "@/components/app/studio-kit";
import { Button } from "@/components/ui/button";
import { HomeCommandBar } from "@/components/app/home-command-bar";
import { Mascot } from "@/components/brand/mascot";
import { orderFor, type PanelId } from "@/lib/intent";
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
import { useSession } from "@/lib/auth-client";
import { getDashboardSummary, getRecentActivity } from "@/lib/server/dashboard";
import { listGenerations, deleteGeneration } from "@/lib/server/ai/ai-usage";
import { getCreditBalance } from "@/lib/server/credits";
import { PLANS, formatCredits, isUnlimitedPlan, type PlanId } from "@/lib/credits";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — CreatorOS AI" },
      {
        name: "description",
        content:
          "Your CreatorOS AI home: quick actions, recent projects, generations, credits and what is coming up.",
      },
      { property: "og:title", content: "Dashboard — CreatorOS AI" },
      {
        property: "og:description",
        content: "Your creative operating system, ready when you are.",
      },
    ],
  }),
  component: DashboardPage,
});

type To = LinkProps["to"] & string;

const quickActions: {
  title: string;
  body: string;
  icon: typeof FolderPlus;
  to: To;
}[] = [
  {
    title: "New AI chat",
    body: "Think out loud with an assistant that knows your voice.",
    icon: MessagesSquare,
    to: "/chat",
  },
  {
    title: "Generate script",
    body: "Go from a rough premise to a structured draft.",
    icon: FileText,
    to: "/script-studio",
  },
  {
    title: "Create image",
    body: "Brand-consistent visuals from a prompt or reference.",
    icon: Wand2,
    to: "/image-studio",
  },
  {
    title: "Create thumbnail",
    body: "Compose a frame that earns the click.",
    icon: ImageIcon,
    to: "/thumbnail-studio",
  },
  {
    title: "Upload file",
    body: "Bring footage, briefs and references into the workspace.",
    icon: Upload,
    to: "/files",
  },
];

const statusTone: Record<string, StateTone> = {
  Idea: "neutral",
  "In progress": "accent",
  Review: "warning",
  Published: "success",
  Archived: "neutral",
};

const generationFeatureLabels: Record<string, string> = {
  chat: "Chat & ideation",
  "script-studio": "Script generation",
  "image-studio": "Image generation",
  "thumbnail-studio": "Thumbnail generation",
};

const generationStatusTone: Record<string, StateTone> = {
  completed: "success",
  pending: "warning",
  failed: "danger",
};

function DashboardPage() {
  const { data: session } = useSession();
  const firstName = session?.user.name?.trim().split(/\s+/)[0];
  const queryClient = useQueryClient();

  const getDashboardSummaryFn = useServerFn(getDashboardSummary);
  const { data: summary, isLoading } = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: () => getDashboardSummaryFn(),
  });

  const listGenerationsFn = useServerFn(listGenerations);
  const { data: recentGenerations, isLoading: isLoadingGenerations } = useQuery({
    queryKey: ["dashboard-recent-generations"],
    queryFn: () => listGenerationsFn({ data: { limit: 5 } }),
    refetchInterval: 15000,
  });

  const deleteGenerationFn = useServerFn(deleteGeneration);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);
  const deleteMutation = useMutation({
    mutationFn: (vars: { generationId: string }) => deleteGenerationFn({ data: vars }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dashboard-recent-generations"] });
      setDeleteTarget(null);
    },
    onError: () => toast.error("Couldn't delete that generation. Try again."),
  });

  const getRecentActivityFn = useServerFn(getRecentActivity);
  const { data: recentActivity, isLoading: isLoadingActivity } = useQuery({
    queryKey: ["dashboard-recent-activity"],
    queryFn: () => getRecentActivityFn(),
    refetchInterval: 15000,
  });

  // Same query key the Billing page uses ("credit-balance") -- shares its
  // cache so this widget and Billing never show conflicting numbers. This
  // card previously showed a hardcoded "Not available yet, once billing is
  // connected" placeholder left over from before Billing & Credits was
  // actually built -- real data existed and worked correctly on Billing/AI
  // Usage the whole time, this dashboard card was just never updated to
  // read it.
  const getCreditBalanceFn = useServerFn(getCreditBalance);
  const { data: creditAccount, isLoading: isLoadingCredits } = useQuery({
    queryKey: ["credit-balance"],
    queryFn: () => getCreditBalanceFn(),
  });
  const creditPlan = creditAccount
    ? (PLANS[creditAccount.planId as PlanId] ?? PLANS.free)
    : undefined;
  const creditPlanUnlimited = creditAccount
    ? isUnlimitedPlan(creditAccount.planId as PlanId)
    : false;

  // Home command bar: the best match brings one panel to the front (never hides data).
  const [panelFront, setPanelFront] = useState<PanelId | undefined>(undefined);
  const [movedId, setMovedId] = useState<PanelId | undefined>(undefined);
  const order = orderFor(panelFront);
  const onPanel = useCallback((p: PanelId | undefined) => {
    setPanelFront(p);
    setMovedId(p);
  }, []);
  const panelProps = (id: PanelId) => ({
    style: { order: order.indexOf(id) },
    moved: movedId === id ? "panel-moved" : "",
  });

  const stats = [
    {
      label: "Projects",
      value: isLoading ? "…" : String(summary?.projectsCount ?? 0),
      note: "total",
    },
    {
      label: "Scheduled",
      value: isLoading ? "…" : String(summary?.scheduledCount ?? 0),
      note: "next 30 days",
    },
  ];

  return (
    <div className="flex flex-col gap-14">
      <section className="relative order-first">
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <h1 className="max-w-3xl font-display text-[clamp(2.5rem,5vw,4rem)] leading-[1.02] tracking-[-0.015em] text-foreground text-balance">
              Good to see you{firstName ? ", " : "."}
              {firstName ? <em className="text-accent-brand">{firstName}.</em> : null}
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-text-muted">
              Tell CreatorOS what you want to do. Your home rearranges around it.
            </p>
          </div>
          <Mascot className="float hidden size-24 shrink-0 sm:block" />
        </div>
        <div className="mt-8 max-w-3xl">
          <HomeCommandBar
            onPanel={onPanel}
            moved={panelFront !== undefined}
            onReset={() => onPanel(undefined)}
          />
        </div>
      </section>

      <section style={panelProps("quick").style} className={panelProps("quick").moved}>
        <SectionLabel>Quick actions</SectionLabel>
        <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
          <Link
            to="/projects"
            className="group relative flex min-h-[240px] flex-col justify-between overflow-hidden rounded-2xl border border-border bg-surface p-7 transition-colors duration-200 hover:border-accent-brand/40 hover:bg-surface-2"
          >
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
              style={{
                background:
                  "radial-gradient(70% 90% at 100% 0%, var(--accent-tint), transparent 65%)",
              }}
            />
            <span className="relative grid size-10 place-items-center rounded-xl border border-border bg-surface-2 text-accent-brand">
              <FolderPlus className="size-[18px]" />
            </span>
            <span className="relative mt-8 block">
              <span className="block text-[20px] font-medium tracking-[-0.02em] text-foreground">
                Create project
              </span>
              <span className="mt-2 block max-w-sm text-sm leading-relaxed text-text-muted">
                Open a new workspace for a client, series or campaign — briefs, scripts, assets and
                schedule in one place.
              </span>
              <span className="mt-5 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-text-subtle">
                Open projects
                <ArrowUpRight className="size-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </span>
          </Link>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {quickActions.map((a) => (
              <Link
                key={a.title}
                to={a.to}
                className="group flex items-start gap-4 rounded-xl border border-border bg-surface p-4 transition-colors duration-200 hover:border-accent-brand/40 hover:bg-surface-2"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-text-muted transition-colors group-hover:text-accent-brand">
                  <a.icon className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-medium text-foreground">{a.title}</span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-text-subtle">
                    {a.body}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section style={panelProps("continue").style} className={panelProps("continue").moved}>
        <SectionLabel>Continue where you left off</SectionLabel>
        <div className="rounded-2xl border border-dashed border-border p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-text-muted">
                <PlayCircle className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-medium text-foreground">Nothing in progress</p>
                <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-text-muted">
                  Drafts, unfinished generations and open studio sessions will reappear here so you
                  can pick up mid-thought.
                </p>
              </div>
            </div>
            <Button asChild variant="outline" size="sm" className="shrink-0">
              <Link to="/script-studio">Start a draft</Link>
            </Button>
          </div>
        </div>
      </section>

      <section
        style={panelProps("projects").style}
        className={`grid gap-10 lg:grid-cols-2 ${panelProps("projects").moved}`}
      >
        <div>
          <SectionLabel
            aside={
              <Link
                to="/projects"
                className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-subtle transition-colors hover:text-accent-brand"
              >
                View all
              </Link>
            }
          >
            Recent projects
          </SectionLabel>
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }, (_, i) => (
                <WireLine key={i} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          ) : summary && summary.recentProjects.length > 0 ? (
            <div className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border">
              {summary.recentProjects.map((p) => (
                <Link
                  key={p.id}
                  to="/projects/$projectId"
                  params={{ projectId: p.id }}
                  className="flex items-center justify-between gap-4 bg-surface px-4 py-3 transition-colors duration-150 hover:bg-surface-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-foreground">{p.name}</p>
                    <p className="font-mono text-[11px] text-text-subtle">
                      Updated {formatDistanceToNow(p.updatedAt, { addSuffix: true })}
                    </p>
                  </div>
                  <StatusPill tone={statusTone[p.status] ?? "neutral"}>{p.status}</StatusPill>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={FolderKanban}
              title="No projects yet"
              description="Projects group everything you make — briefs, scripts, assets and schedule — into one surface."
              action={
                <Button asChild variant="outline" size="sm">
                  <Link to="/projects">Create your first project</Link>
                </Button>
              }
            />
          )}
        </div>

        <div>
          <SectionLabel
            aside={
              <Link
                to="/ai-usage"
                className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-subtle transition-colors hover:text-accent-brand"
              >
                Usage
              </Link>
            }
          >
            Recent AI generations
          </SectionLabel>
          {isLoadingGenerations ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }, (_, i) => (
                <WireLine key={i} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          ) : recentGenerations && recentGenerations.length > 0 ? (
            <div className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border">
              {recentGenerations.map((g) => {
                const label = generationFeatureLabels[g.feature] ?? g.feature;
                return (
                  <div
                    key={g.id}
                    className="group flex items-center justify-between gap-4 bg-surface px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-foreground">{label}</p>
                      <p className="font-mono text-[11px] text-text-subtle">
                        {formatDistanceToNow(new Date(g.createdAt), { addSuffix: true })}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <StatusPill tone={generationStatusTone[g.status] ?? "neutral"}>
                        {g.status}
                      </StatusPill>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 text-text-subtle opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                        onClick={() => setDeleteTarget({ id: g.id, label })}
                        aria-label={`Delete ${label} generation`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={Sparkles}
              title="No generations yet"
              description="Scripts, images, thumbnails and chat replies you generate will be listed here with their credit cost."
              action={
                <Button asChild variant="outline" size="sm">
                  <Link to="/chat">Open AI chat</Link>
                </Button>
              }
            />
          )}
        </div>
      </section>

      <section
        style={panelProps("activity").style}
        className={`grid gap-10 lg:grid-cols-[1.1fr_1fr] ${panelProps("activity").moved}`}
      >
        <div>
          <SectionLabel>Recent activity</SectionLabel>
          {isLoadingActivity ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }, (_, i) => (
                <WireLine key={i} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          ) : recentActivity && recentActivity.length > 0 ? (
            <div className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border">
              {recentActivity.map((a) => (
                <Link
                  key={a.id}
                  to="/projects/$projectId"
                  params={{ projectId: a.projectId }}
                  className="flex items-center justify-between gap-4 bg-surface px-4 py-3 transition-colors duration-150 hover:bg-surface-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-foreground">
                      {a.action}
                      {a.detail ? <span className="text-text-subtle"> — {a.detail}</span> : null}
                    </p>
                    <p className="font-mono text-[11px] text-text-subtle">
                      {a.projectName} ·{" "}
                      {formatDistanceToNow(new Date(a.createdAt), { addSuffix: true })}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={History}
              title="Nothing has happened yet"
              description="Generations, edits and shares will appear here as a chronological trail of your work."
            />
          )}
        </div>

        <div>
          <SectionLabel>AI credits</SectionLabel>
          <div className="rounded-2xl border border-border p-7">
            {isLoadingCredits ? (
              <WireLine className="h-6 w-40" />
            ) : creditAccount && creditPlan ? (
              <>
                <p className="text-[14px] font-medium text-foreground">{creditPlan.name} plan</p>
                <p className="mt-2 font-mono text-[13px] text-accent-brand">
                  {creditPlanUnlimited
                    ? "Unlimited credits"
                    : `${creditAccount.balance.toLocaleString()} of ${formatCredits(creditPlan)} remaining`}
                </p>
              </>
            ) : (
              <p className="text-[14px] text-foreground">Not available yet</p>
            )}
            <div className="mt-6 flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link to="/ai-usage">Usage breakdown</Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link to="/billing">Billing</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section style={panelProps("stats").style} className={panelProps("stats").moved}>
        <SectionLabel>Workspace stats</SectionLabel>
        <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2">
          {stats.map((s) => (
            <div key={s.label} className="bg-surface p-6">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-subtle">
                {s.label}
              </p>
              <p className="mt-3 font-mono text-[26px] leading-none text-foreground">{s.value}</p>
              <p className="mt-2 text-[12px] text-text-subtle">{s.note}</p>
            </div>
          ))}
        </div>
      </section>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this generation?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleteTarget?.label}" and any generated assets will be permanently removed. This
              can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                deleteTarget && deleteMutation.mutate({ generationId: deleteTarget.id })
              }
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
