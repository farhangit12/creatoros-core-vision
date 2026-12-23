import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNow } from "date-fns";
import { useState } from "react";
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
import { Launcher } from "@/components/app/page-icons";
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

  const latestProject = summary?.recentProjects[0];
  const latestGeneration = recentGenerations?.[0];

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
    <div className="flex flex-col gap-16 lg:gap-20">
      <section className="flex flex-col items-center pt-6 text-center lg:pt-[6vh]">
        <h1 className="text-[clamp(1.9rem,4vw,2.9rem)] font-medium leading-[1.08] tracking-[-0.035em] text-foreground text-balance">
          Good to see you{firstName ? `, ${firstName}` : ""}.
        </h1>
        <p className="mt-3 text-[16px] text-text-muted sm:text-[17px]">
          What are you making today?
        </p>
        <div className="mt-10 w-full lg:mt-12">
          <Launcher className="mx-auto max-w-[420px] sm:flex sm:max-w-none sm:flex-wrap sm:justify-center sm:gap-x-3 sm:[&>li]:w-[104px]" />
        </div>
      </section>

      <section className="mx-auto w-full max-w-[760px]">
        <SectionLabel>Continue where you left off</SectionLabel>
        {isLoading || isLoadingGenerations ? (
          <WireLine className="h-16 w-full rounded-2xl" />
        ) : latestProject || latestGeneration ? (
          <div className="overflow-hidden rounded-3xl bg-surface p-1.5">
            {latestProject ? (
              <Link
                to="/projects/$projectId"
                params={{ projectId: latestProject.id }}
                className="flex min-h-14 items-center gap-3 rounded-2xl px-4 py-2 transition-colors hover:bg-surface-2"
              >
                <FolderKanban className="size-[18px] shrink-0 text-accent-brand" />
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-foreground">
                  {latestProject.name}
                </span>
                <span className="shrink-0 text-[13px] text-text-muted">
                  {formatDistanceToNow(latestProject.updatedAt, { addSuffix: true })}
                </span>
              </Link>
            ) : null}
            {latestGeneration ? (
              <Link
                to="/library"
                className="flex min-h-14 items-center gap-3 rounded-2xl px-4 py-2 transition-colors hover:bg-surface-2"
              >
                <Sparkles className="size-[18px] shrink-0 text-accent-brand" />
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-foreground">
                  {generationFeatureLabels[latestGeneration.feature] ?? latestGeneration.feature}
                </span>
                <span className="shrink-0 text-[13px] text-text-muted">
                  {formatDistanceToNow(new Date(latestGeneration.createdAt), { addSuffix: true })}
                </span>
              </Link>
            ) : null}
          </div>
        ) : (
          <p className="rounded-3xl bg-surface px-5 py-5 text-[14px] leading-relaxed text-text-muted">
            <span className="font-medium text-foreground">Nothing in progress.</span> Your latest
            project and AI work will appear here so you can pick up where you stopped.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild variant="outline" className="h-11 rounded-full px-5">
            <Link to="/projects">
              <FolderPlus /> Create project
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11 rounded-full px-5">
            <Link to="/files">
              <Upload /> Upload file
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11 rounded-full px-5">
            <Link to="/script-studio">
              <FileText /> Start a draft
            </Link>
          </Button>
        </div>
      </section>

      <section className="grid gap-12 lg:grid-cols-2 lg:gap-10">
        <div>
          <SectionLabel
            aside={
              <Link
                to="/projects"
                className="text-[13px] text-text-muted transition-colors hover:text-foreground"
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
            <div className="divide-y divide-border-subtle overflow-hidden rounded-3xl bg-surface">
              {summary.recentProjects.map((p) => (
                <Link
                  key={p.id}
                  to="/projects/$projectId"
                  params={{ projectId: p.id }}
                  className="flex items-center justify-between min-h-16 gap-4 px-5 py-3 transition-colors duration-150 hover:bg-surface-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-foreground">{p.name}</p>
                    <p className="text-[13px] text-text-muted">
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
                className="text-[13px] text-text-muted transition-colors hover:text-accent-brand"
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
            <div className="divide-y divide-border-subtle overflow-hidden rounded-3xl bg-surface">
              {recentGenerations.map((g) => {
                const label = generationFeatureLabels[g.feature] ?? g.feature;
                return (
                  <div
                    key={g.id}
                    className="group flex items-center justify-between min-h-16 gap-4 px-5 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium text-foreground">{label}</p>
                      <p className="text-[13px] text-text-muted">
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
                        className="size-9 rounded-full text-text-muted transition-opacity hover:text-danger focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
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

      <section className="grid gap-12 lg:grid-cols-2 lg:gap-10">
        <div>
          <SectionLabel>Recent activity</SectionLabel>
          {isLoadingActivity ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }, (_, i) => (
                <WireLine key={i} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          ) : recentActivity && recentActivity.length > 0 ? (
            <div className="divide-y divide-border-subtle overflow-hidden rounded-3xl bg-surface">
              {recentActivity.map((a) => (
                <Link
                  key={a.id}
                  to="/projects/$projectId"
                  params={{ projectId: a.projectId }}
                  className="flex items-center justify-between min-h-16 gap-4 px-5 py-3 transition-colors duration-150 hover:bg-surface-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-foreground">
                      {a.action}
                      {a.detail ? <span className="text-text-muted"> — {a.detail}</span> : null}
                    </p>
                    <p className="text-[13px] text-text-muted">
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
          <div className="rounded-3xl bg-surface p-6">
            {isLoadingCredits ? (
              <WireLine className="h-6 w-40" />
            ) : creditAccount && creditPlan ? (
              <>
                <p className="text-[14px] font-medium text-foreground">{creditPlan.name} plan</p>
                <p className="mt-1.5 text-[15px] tabular-nums text-text-muted">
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
          <div className="mt-10">
            <SectionLabel>Workspace stats</SectionLabel>
            <dl className="grid grid-cols-2 rounded-3xl bg-surface p-6">
              {stats.map((s) => (
                <div key={s.label} className="flex flex-col">
                  <dt className="text-[13px] text-text-muted">
                    {s.label}, {s.note}
                  </dt>
                  <dd className="mt-1.5 text-[26px] font-medium leading-none tabular-nums text-foreground">
                    {s.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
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
