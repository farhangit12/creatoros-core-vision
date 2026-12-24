import { useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNow } from "date-fns";
import {
  FileText,
  FolderPlus,
  GalleryThumbnails,
  Image as ImageIcon,
  MessagesSquare,
  Pause,
  Play,
  Upload,
  CalendarRange,
  type LucideIcon,
} from "lucide-react";
import { StatusPill, WireLine, type StateTone } from "@/components/app/studio-kit";
import { Launcher } from "@/components/app/page-icons";
import { useSession } from "@/lib/auth-client";
import type { Brief } from "@/lib/brief";
import { getDashboardSummary } from "@/lib/server/dashboard";
import { listGenerations } from "@/lib/server/ai/ai-usage";
import { getCreditBalance } from "@/lib/server/credits";
import { planOf } from "@/lib/credits";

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

const ROWS = 3;

const featureLabels: Record<string, string> = {
  chat: "Conversation",
  "script-studio": "Script",
  "image-studio": "Image",
  "thumbnail-studio": "Thumbnail",
  agents: "Agent run",
};
const STUDIOS = ["script-studio", "image-studio", "thumbnail-studio"];

type Generation = Awaited<ReturnType<typeof listGenerations>>[number];

/** What the person asked for, when the work kept it. */
function titleOf({ feature, input }: Generation): string {
  const { topic, prompt } = (input ?? {}) as { topic?: unknown; prompt?: unknown };
  const words = topic || prompt;
  return typeof words === "string" && words ? words : (featureLabels[feature] ?? feature);
}

/** Back to the work itself: the studio with it reopened, or the conversation. */
function reopen(g: Generation) {
  if (g.feature === "chat")
    return {
      to: "/chat",
      search: g.conversationId ? { conversationId: g.conversationId } : {},
    } as const;
  if (STUDIOS.includes(g.feature))
    return { to: `/${g.feature}` as "/script-studio", search: { reedit: g.id } } as const;
  return { to: "/library" } as const;
}

type Shortcut = { label: string; icon: LucideIcon; to: string; brief?: Brief };
const shortcuts: readonly Shortcut[] = [
  { label: "Create project", icon: FolderPlus, to: "/projects" },
  { label: "Upload file", icon: Upload, to: "/files" },
  { label: "Start a draft", icon: FileText, to: "/script-studio" },
  {
    label: "Script: 3 mistakes beginners make",
    icon: FileText,
    to: "/script-studio",
    brief: { topic: "3 mistakes beginners make" },
  },
  {
    label: "Thumbnail: before and after",
    icon: GalleryThumbnails,
    to: "/thumbnail-studio",
    brief: { topic: "Before and after", platform: "youtube" },
  },
  {
    label: "Image: a desk at sunrise",
    icon: ImageIcon,
    to: "/image-studio",
    brief: { topic: "A tidy desk by a window at sunrise, soft light" },
  },
  { label: "Plan content", icon: CalendarRange, to: "/content-planner" },
  { label: "Start an AI chat", icon: MessagesSquare, to: "/chat" },
];

/** Slow running row of shortcuts. It stops under the pointer, on focus, and with the button. */
function Belt() {
  const [moving, setMoving] = useState(true);
  const ToggleIcon = moving ? Pause : Play;
  return (
    <div className="mx-auto flex w-full max-w-[860px] items-center gap-2">
      <div className="belt min-w-0 flex-1 py-1" data-moving={moving}>
        <div>
          {[false, true].map((copy) => (
            // The second copy only fills the loop: hidden from keyboards and screen readers.
            <ul key={String(copy)} inert={copy} className="flex shrink-0 gap-2 pr-2">
              {shortcuts.map((s) => (
                <li key={s.label}>
                  <Link
                    to={s.to}
                    {...(s.brief ? { state: { brief: s.brief } } : {})}
                    className="flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-surface px-4 text-[14px] text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-surface-3"
                  >
                    <s.icon className="size-4 text-accent-brand" aria-hidden="true" />
                    {s.label}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setMoving((v) => !v)}
        aria-label={moving ? "Stop the moving shortcuts" : "Start the moving shortcuts"}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-text-muted transition-colors hover:bg-surface-2 hover:text-foreground motion-reduce:hidden"
      >
        <ToggleIcon className="size-4" />
      </button>
    </div>
  );
}

function Pane({
  title,
  aside,
  loading,
  children,
}: {
  title: string;
  aside: ReactNode;
  loading: boolean;
  children: ReactNode;
}) {
  return (
    <section className="glass flex min-w-0 flex-col rounded-3xl p-2">
      <div className="flex h-11 items-center justify-between gap-3 pl-3.5 pr-1">
        <h2 className="text-[15px] font-medium text-foreground">{title}</h2>
        {aside}
      </div>
      {loading ? (
        <div className="space-y-2 p-2">
          {Array.from({ length: ROWS }, (_, i) => (
            <WireLine key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : (
        children
      )}
    </section>
  );
}

const asideClass =
  "flex h-11 items-center rounded-full px-3 text-[13px] text-text-muted transition-colors hover:text-foreground";
const rowClass =
  "flex min-h-14 items-center gap-3 rounded-2xl px-3.5 py-2 transition-colors duration-150 hover:bg-surface-2";

function DashboardPage() {
  const { data: session } = useSession();
  const firstName = session?.user.name?.trim().split(/\s+/)[0];

  const getDashboardSummaryFn = useServerFn(getDashboardSummary);
  const { data: summary, isLoading } = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: () => getDashboardSummaryFn(),
  });
  const listGenerationsFn = useServerFn(listGenerations);
  const { data: made = [], isLoading: isLoadingMade } = useQuery({
    queryKey: ["dashboard-recent-generations"],
    queryFn: () => listGenerationsFn({ data: { limit: ROWS } }),
  });
  // Same key as the Billing page, so the two never show different numbers.
  const getCreditBalanceFn = useServerFn(getCreditBalance);
  const { data: credits, isLoading: isLoadingCredits } = useQuery({
    queryKey: ["credit-balance"],
    queryFn: () => getCreditBalanceFn(),
  });
  const plan = credits ? planOf(credits.planId) : undefined;
  const recentProjects = summary?.recentProjects.slice(0, ROWS) ?? [];

  return (
    <div className="flex flex-1 flex-col gap-8 lg:gap-9">
      <section className="flex flex-1 flex-col items-center justify-center pt-4 text-center">
        <h1 className="text-[clamp(1.9rem,4vw,3rem)] font-medium leading-[1.08] tracking-[-0.035em] text-foreground text-balance">
          Good to see you{firstName ? `, ${firstName}` : ""}.
        </h1>
        <p className="mt-2.5 text-[16px] text-text-muted sm:text-[17px]">
          What are you making today?
        </p>
        <div className="mt-8 w-full lg:mt-9">
          <Launcher className="mx-auto max-w-[420px] sm:flex sm:max-w-none sm:flex-wrap sm:justify-center sm:gap-x-3 sm:[&>li]:w-[108px]" />
        </div>
      </section>

      <Belt />

      <div className="grid gap-3 lg:grid-cols-3">
        <Pane
          title="Recent projects"
          loading={isLoading}
          aside={
            <Link to="/projects" className={asideClass}>
              View all
            </Link>
          }
        >
          {recentProjects.map((p) => (
            <Link
              key={p.id}
              to="/projects/$projectId"
              params={{ projectId: p.id }}
              className={rowClass}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium text-foreground">
                  {p.name}
                </span>
                <span className="block text-[13px] text-text-muted">
                  {formatDistanceToNow(p.updatedAt, { addSuffix: true })}
                </span>
              </span>
              <StatusPill tone={statusTone[p.status] ?? "neutral"}>{p.status}</StatusPill>
            </Link>
          ))}
          {recentProjects.length === 0 ? (
            <Link to="/projects" className={rowClass}>
              <span className="text-[14px] text-text-muted">
                No projects yet.{" "}
                <span className="font-medium text-foreground">Create your first project</span>
              </span>
            </Link>
          ) : null}
        </Pane>

        <Pane
          title="Made with AI"
          loading={isLoadingMade}
          aside={
            <Link to="/library" className={asideClass}>
              Open Library
            </Link>
          }
        >
          {made.map((g) => (
            <Link key={g.id} {...reopen(g)} className={rowClass}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium text-foreground">
                  {titleOf(g)}
                </span>
                <span className="block text-[13px] text-text-muted">
                  {featureLabels[g.feature] ?? g.feature} ·{" "}
                  {formatDistanceToNow(new Date(g.createdAt), { addSuffix: true })}
                </span>
              </span>
              {g.status === "completed" ? null : (
                <StatusPill tone={g.status === "failed" ? "danger" : "warning"}>
                  {g.status}
                </StatusPill>
              )}
            </Link>
          ))}
          {made.length === 0 ? (
            <Link to="/chat" className={rowClass}>
              <span className="text-[14px] text-text-muted">
                Nothing made yet. <span className="font-medium text-foreground">Open AI chat</span>
              </span>
            </Link>
          ) : null}
        </Pane>

        <Pane
          title="This month"
          loading={isLoadingCredits || isLoading}
          aside={
            <Link to="/ai-usage" className={asideClass}>
              Usage
            </Link>
          }
        >
          <dl className="grid flex-1 grid-cols-2 content-around gap-y-4 px-3.5 pb-3">
            <div className="col-span-2">
              <dt className="text-[13px] text-text-muted">
                Credits left{plan ? `, ${plan.name} plan` : ""}
              </dt>
              <dd className="mt-1 text-[28px] font-medium leading-none tabular-nums tracking-[-0.02em] text-foreground">
                {!credits || !plan
                  ? "Not available"
                  : plan.monthlyCredits === null
                    ? "Unlimited"
                    : credits.balance.toLocaleString()}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-text-muted">Projects</dt>
              <dd className="mt-1 text-[20px] font-medium leading-none tabular-nums text-foreground">
                {summary?.projectsCount ?? 0}
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-text-muted">Scheduled, next 30 days</dt>
              <dd className="mt-1 text-[20px] font-medium leading-none tabular-nums text-foreground">
                {summary?.scheduledCount ?? 0}
              </dd>
            </div>
          </dl>
        </Pane>
      </div>
    </div>
  );
}
