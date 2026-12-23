import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, EmptyState } from "@/components/app/primitives";
import { AiNotice } from "@/components/app/studio-kit";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  getAgentRun,
  listAgentRuns,
  resolveAgentApproval,
  startAgentRun,
} from "@/lib/server/agent";

export const Route = createFileRoute("/_app/agents")({
  head: () => ({
    meta: [
      { title: "Agents — CreatorOS AI" },
      { name: "description", content: "Give the AI a goal and watch every step it takes." },
      { property: "og:title", content: "Agents — CreatorOS AI" },
      { property: "og:description", content: "Give the AI a goal and watch every step it takes." },
    ],
  }),
  component: AgentsPage,
});

type Run = Awaited<ReturnType<typeof startAgentRun>>;

const STATUS_LABEL: Record<string, string> = {
  running: "Running",
  awaiting_approval: "Waiting for your approval",
  succeeded: "Done",
  failed: "Stopped",
  rejected: "Rejected",
};

function AgentsPage() {
  const queryClient = useQueryClient();
  const startFn = useServerFn(startAgentRun);
  const approveFn = useServerFn(resolveAgentApproval);
  const listFn = useServerFn(listAgentRuns);
  const getFn = useServerFn(getAgentRun);
  const [goal, setGoal] = useState("");
  const [activeRun, setActiveRun] = useState<Run | null>(null);

  const runs = useQuery({ queryKey: ["agent-runs"], queryFn: () => listFn() });

  const refreshRuns = () => void queryClient.invalidateQueries({ queryKey: ["agent-runs"] });

  const startMutation = useMutation({
    mutationFn: (text: string) => startFn({ data: { goal: text } }),
    onSuccess: (run) => {
      setActiveRun(run);
      setGoal("");
      refreshRuns();
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Couldn't start the agent."),
  });

  const approveMutation = useMutation({
    mutationFn: (vars: { runId: string; approve: boolean }) => approveFn({ data: vars }),
    onSuccess: (run) => {
      setActiveRun(run);
      refreshRuns();
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Couldn't update the run."),
  });

  const openMutation = useMutation({
    mutationFn: (runId: string) => getFn({ data: { runId } }),
    onSuccess: (run) => setActiveRun(run),
    onError: () => toast.error("Couldn't open that run."),
  });

  const trimmed = goal.trim();
  const pendingApproval = activeRun?.steps.at(-1);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Intelligence"
        title="Agents"
        description="Describe a goal. The agent can search your files and memories, and asks before it saves anything. Each planning step costs 2 credits, and a run stops after a few steps."
      />

      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (trimmed) startMutation.mutate(trimmed);
        }}
      >
        <Textarea
          value={goal}
          onChange={(event) => setGoal(event.target.value)}
          maxLength={1000}
          rows={3}
          placeholder="e.g. Find what I wrote about thumbnails and remember my preferred style."
          aria-label="Agent goal"
        />
        <div className="flex items-center justify-between gap-3">
          <AiNotice />
          <Button type="submit" disabled={!trimmed || startMutation.isPending}>
            {startMutation.isPending ? "Running…" : "Run agent"}
          </Button>
        </div>
      </form>

      {activeRun ? (
        <section className="space-y-4 rounded-xl border border-border bg-surface p-5">
          <div>
            <p className="text-xs text-text-subtle">
              {STATUS_LABEL[activeRun.status] ?? activeRun.status}
            </p>
            <p className="mt-1 text-sm font-medium text-foreground">{activeRun.goal}</p>
          </div>

          <ol className="space-y-3">
            {activeRun.steps.map((step) => (
              <li
                key={step.index}
                className="rounded-lg border border-border-subtle p-3 text-[13px]"
              >
                <p className="font-medium text-foreground">
                  {step.kind.replace("_", " ")}
                  {step.tool ? ` · ${step.tool}` : ""}
                </p>
                {"input" in step ? (
                  <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs text-text-muted">
                    {JSON.stringify(step.input, null, 2)}
                  </pre>
                ) : null}
                {step.output ? (
                  <p className="mt-2 whitespace-pre-wrap text-text-muted">{step.output}</p>
                ) : null}
              </li>
            ))}
          </ol>

          {activeRun.status === "awaiting_approval" && pendingApproval?.kind === "approval" ? (
            <div className="flex items-center gap-2">
              <Button
                disabled={approveMutation.isPending}
                onClick={() => approveMutation.mutate({ runId: activeRun.id, approve: true })}
              >
                Approve
              </Button>
              <Button
                variant="outline"
                disabled={approveMutation.isPending}
                onClick={() => approveMutation.mutate({ runId: activeRun.id, approve: false })}
              >
                Reject
              </Button>
            </div>
          ) : null}

          {activeRun.result ? (
            <p className="whitespace-pre-wrap border-t border-border-subtle pt-4 text-sm text-foreground">
              {activeRun.result}
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-foreground">Past runs</h2>
        {runs.isLoading ? (
          <p className="text-sm text-text-muted">Loading…</p>
        ) : runs.isError ? (
          <p className="text-sm text-destructive">Couldn't load past runs.</p>
        ) : runs.data && runs.data.length > 0 ? (
          <ul className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border bg-surface">
            {runs.data.map((run) => (
              <li key={run.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-4 px-5 py-3 text-left hover:bg-surface-2"
                  onClick={() => openMutation.mutate(run.id)}
                >
                  <span className="truncate text-sm text-foreground">{run.goal}</span>
                  <span className="shrink-0 text-xs text-text-subtle">
                    {STATUS_LABEL[run.status] ?? run.status}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={Bot}
            title="No runs yet"
            description="Your agent runs and their steps will show up here."
          />
        )}
      </section>
    </div>
  );
}
