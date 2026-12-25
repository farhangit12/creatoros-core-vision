import { useState, type PointerEvent, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNow } from "date-fns";
import { PageHeader } from "@/components/app/primitives";
import { Segmented } from "@/components/app/segmented";
import { StatusPill, WireLine, type StateTone } from "@/components/app/studio-kit";
import { Button } from "@/components/ui/button";
import { planOf } from "@/lib/credits";
import { getAnalytics } from "@/lib/server/analytics";
import { getCreditBalance } from "@/lib/server/credits";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics — Cognition AI" },
      { name: "description", content: "What you made, the credits you used and what comes next." },
    ],
  }),
  component: AnalyticsPage,
});

type Period = "7" | "30" | "90";
type Data = Awaited<ReturnType<typeof getAnalytics>>;

const tools: Record<string, { name: string; one: string }> = {
  chat: { name: "AI Chat", one: "Chat reply" },
  "script-studio": { name: "Script Studio", one: "Script" },
  "image-studio": { name: "Image Studio", one: "Image" },
  "thumbnail-studio": { name: "Thumbnail Studio", one: "Thumbnail" },
  agents: { name: "Agents", one: "Agent run" },
};
const STUDIOS = ["script-studio", "image-studio", "thumbnail-studio"];
const statusTone: Record<string, StateTone> = {
  "In progress": "accent",
  Review: "warning",
  Published: "success",
};

/** Back to the work itself: the studio with it reopened, or the conversation. */
function reopen(work: Data["recentWork"][number]) {
  if (work.feature === "chat")
    return {
      to: "/chat",
      search: work.conversationId ? { conversationId: work.conversationId } : {},
    } as const;
  if (STUDIOS.includes(work.feature))
    return { to: `/${work.feature}` as "/script-studio", search: { reedit: work.id } } as const;
  return { to: "/library" } as const;
}

const dayName = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** The next round, even number, so the middle line is a whole number too. */
function roundUp(value: number) {
  const unit = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return Math.max(4, [1, 2, 4, 6, 10].map((n) => n * unit).find((n) => n >= value) ?? value);
}

function PerDay({ days }: { days: Data["days"] }) {
  const [at, setAt] = useState<number | null>(null);
  const top = roundUp(Math.max(...days.map((d) => d.count)));
  const seen = at === null ? undefined : days[at];
  const find = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const n = Math.floor(((event.clientX - box.left) / box.width) * days.length);
    setAt(Math.min(days.length - 1, Math.max(0, n)));
  };
  return (
    <figure>
      <div className="flex gap-3" aria-hidden="true">
        <div className="flex h-44 flex-col justify-between text-right text-[12px] leading-none tabular-nums text-text-muted">
          <span>{top.toLocaleString()}</span>
          <span>{(top / 2).toLocaleString()}</span>
          <span>0</span>
        </div>
        <div
          className="relative h-44 min-w-0 flex-1 touch-pan-y"
          onPointerMove={find}
          onPointerDown={find}
          onPointerLeave={() => setAt(null)}
        >
          {["top-0", "top-1/2", "bottom-0"].map((place) => (
            <span key={place} className={cn("absolute inset-x-0 h-px bg-border", place)} />
          ))}
          <div className="absolute inset-0 flex items-end">
            {days.map((d, i) => (
              <div
                key={d.date}
                className="flex h-full min-w-0 flex-1 items-end justify-center px-px"
              >
                <div
                  className={cn(
                    "w-full max-w-6 rounded-t-[4px] bg-accent-brand transition-opacity duration-150",
                    at !== null && at !== i && "opacity-45",
                  )}
                  style={{ height: `${(d.count / top) * 100}%` }}
                />
              </div>
            ))}
          </div>
          {seen && at !== null ? (
            <div
              className="pointer-events-none absolute -top-3 z-10 whitespace-nowrap rounded-xl bg-popover px-3 py-2 text-[13px] text-text-muted shadow-popover ring-1 ring-border"
              style={
                at < days.length / 2
                  ? { left: `${((at + 1) / days.length) * 100}%` }
                  : { right: `${((days.length - at) / days.length) * 100}%` }
              }
            >
              <span className="font-medium tabular-nums text-foreground">{seen.count}</span>{" "}
              {dayName(seen.date)}
            </div>
          ) : null}
        </div>
      </div>
      <div
        aria-hidden="true"
        className="mt-2 flex justify-between pl-8 text-[12px] text-text-muted"
      >
        <span>{dayName(days[0]!.date)}</span>
        <span>{dayName(days[days.length - 1]!.date)}</span>
      </div>
      <details className="mt-3 text-[13px]">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-text-muted hover:text-foreground">
          Show the numbers
        </summary>
        <div
          className="max-h-60 overflow-y-auto rounded-2xl bg-surface-2"
          tabIndex={0}
          role="region"
          aria-label="Made per day"
        >
          <table className="w-full text-left tabular-nums">
            <thead className="text-text-muted">
              <tr>
                <th className="px-4 py-2 font-normal">Day (UTC)</th>
                <th className="px-4 py-2 text-right font-normal">Made</th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.date}>
                  <td className="px-4 py-1.5">{dayName(d.date)}</td>
                  <td className="px-4 py-1.5 text-right">{d.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

function Block({
  title,
  link,
  className,
  children,
}: {
  title: string;
  link?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("min-w-0 rounded-3xl bg-surface p-5 sm:p-6", className)}>
      <div className="mb-4 flex min-h-8 items-center justify-between gap-3">
        <h2 className="text-[16px] font-medium tracking-[-0.01em]">{title}</h2>
        {link}
      </div>
      {children}
    </section>
  );
}

const linkClass =
  "-my-1.5 flex min-h-11 items-center text-[13px] text-text-muted transition-colors hover:text-foreground";
const rowClass =
  "-mx-3 flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-150 hover:bg-surface-2";
const ago = (date: string | Date) => formatDistanceToNow(new Date(date), { addSuffix: true });

function AnalyticsPage() {
  const [period, setPeriod] = useState<Period>("30");
  const days = Number(period) as 7 | 30 | 90;
  const getAnalyticsFn = useServerFn(getAnalytics);
  const { data, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: ["analytics", days],
    queryFn: () => getAnalyticsFn({ data: { days } }),
    placeholderData: keepPreviousData,
  });
  // Same key as the Billing page, so the two never show different numbers.
  const getCreditBalanceFn = useServerFn(getCreditBalance);
  const { data: credits } = useQuery({
    queryKey: ["credit-balance"],
    queryFn: () => getCreditBalanceFn(),
  });
  const plan = credits ? planOf(credits.planId) : undefined;
  const change = data ? data.made - data.madeBefore : 0;
  const most = data?.tools[0]?.count ?? 1;

  const numbers = data && [
    {
      label: "Made with AI",
      value: data.made,
      note:
        change === 0
          ? `Same as the ${days} days before`
          : `${Math.abs(change).toLocaleString()} ${change > 0 ? "more" : "fewer"} than the ${days} days before`,
    },
    {
      label: "Credits used",
      value: data.creditsUsed,
      note:
        !credits || !plan
          ? "Loading what is left…"
          : plan.monthlyCredits === null
            ? `${plan.name} plan, no monthly limit`
            : `${credits.balance.toLocaleString()} left on the ${plan.name} plan`,
    },
    { label: "Active projects", value: data.projects, note: "Right now" },
    { label: "Scheduled", value: data.scheduled, note: "In the next 30 days" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description="What you made, what it used and what comes next."
      />
      <Segmented
        label="Period"
        className="w-fit"
        value={period}
        onChange={setPeriod}
        options={[
          { value: "7", label: "7 days" },
          { value: "30", label: "30 days" },
          { value: "90", label: "90 days" },
        ]}
      />

      {isError && !data ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-surface p-6"
        >
          <p className="text-[14px] text-text-muted">Couldn't load your numbers.</p>
          <Button variant="outline" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : !data || !numbers ? (
        <div className="space-y-4" aria-busy="true">
          <WireLine className="h-32 w-full rounded-3xl" />
          <WireLine className="h-72 w-full rounded-3xl" />
        </div>
      ) : (
        <div className={cn("space-y-4 transition-opacity", isPlaceholderData && "opacity-60")}>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-7 rounded-3xl bg-surface p-5 sm:p-6 lg:grid-cols-4">
            {numbers.map((n) => (
              <div key={n.label}>
                <dt className="text-[13px] text-text-muted">{n.label}</dt>
                <dd>
                  <p className="mt-2 text-[30px] font-medium leading-none tracking-[-0.03em]">
                    {n.value.toLocaleString()}
                  </p>
                  <p className="mt-2 text-[13px] leading-snug text-text-muted">{n.note}</p>
                </dd>
              </div>
            ))}
          </dl>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <Block title="Made per day">
              {data.made > 0 ? (
                <PerDay days={data.days} />
              ) : (
                <p className="text-[14px] text-text-muted">
                  Nothing made in the last {days} days. Your first chat, script or picture shows up
                  here.
                </p>
              )}
            </Block>
            <Block
              title="By tool"
              link={
                <Link to="/ai-usage" className={linkClass}>
                  Full history
                </Link>
              }
            >
              {data.tools.length > 0 ? (
                <ul className="space-y-4">
                  {data.tools.map((t) => (
                    <li key={t.feature} className="text-[14px]">
                      <div className="flex justify-between gap-3">
                        <span>{tools[t.feature]?.name ?? t.feature}</span>
                        <span className="tabular-nums">{t.count.toLocaleString()}</span>
                      </div>
                      <div
                        aria-hidden="true"
                        className="mt-2 h-2 rounded-r-[4px] bg-accent-brand"
                        style={{ width: `${(t.count / most) * 100}%` }}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[14px] text-text-muted">No tools used yet in this period.</p>
              )}
            </Block>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Block
              title="Recent projects"
              link={
                <Link to="/projects" className={linkClass}>
                  All projects
                </Link>
              }
            >
              {data.recentProjects.map((p) => (
                <Link
                  key={p.id}
                  to="/projects/$projectId"
                  params={{ projectId: p.id }}
                  className={rowClass}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{p.name}</span>
                    <span className="block text-[13px] text-text-muted">{ago(p.updatedAt)}</span>
                  </span>
                  <StatusPill tone={statusTone[p.status] ?? "neutral"}>{p.status}</StatusPill>
                </Link>
              ))}
              {data.recentProjects.length === 0 ? (
                <p className="text-[14px] text-text-muted">No projects yet.</p>
              ) : null}
            </Block>
            <Block
              title="Latest work"
              link={
                <Link to="/library" className={linkClass}>
                  Open Library
                </Link>
              }
            >
              {data.recentWork.map((w) => (
                <Link key={w.id} {...reopen(w)} className={rowClass}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">
                      {w.title || (tools[w.feature]?.one ?? w.feature)}
                    </span>
                    <span className="block text-[13px] text-text-muted">
                      {tools[w.feature]?.one ?? w.feature}, {ago(w.createdAt)}
                    </span>
                  </span>
                  {w.status === "completed" ? null : (
                    <StatusPill tone={w.status === "failed" ? "danger" : "warning"}>
                      {w.status}
                    </StatusPill>
                  )}
                </Link>
              ))}
              {data.recentWork.length === 0 ? (
                <p className="text-[14px] text-text-muted">Nothing made yet.</p>
              ) : null}
            </Block>
          </div>
        </div>
      )}
    </div>
  );
}
