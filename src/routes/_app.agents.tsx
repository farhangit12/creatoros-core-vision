import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, EmptyState } from "@/components/app/primitives";
import { CREDIT_ESTIMATES, formatEstimate } from "@/lib/credits";
import { ReplyText } from "@/components/app/reply-text";
import { AiNotice } from "@/components/app/studio-kit";
import { Button } from "@/components/ui/button";
import { useDraft } from "@/components/app/use-draft";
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

/** What a step did, in plain words. */
function stepTitle({ kind, tool, output }: Run["steps"][number]): string {
  const saving = tool === "save_memory";
  if (kind === "approval") {
    if (output === "approved") return "You said yes";
    if (output === "rejected") return "You said no";
    return "Wants to save this to AI memory";
  }
  if (kind === "tool_call")
    return saving ? "Saving to AI memory" : "Searching your files and memories";
  if (kind === "tool_result") return saving ? "Result" : "What it found";
  return "Stopped";
}

/** The text a step works with: what it searches for, or what it wants to save. */
function stepText(input: unknown): string | undefined {
  const { query, content } = (input ?? {}) as { query?: string; content?: string };
  return query ?? content;
}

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

  useDraft<string>("agent-goal", goal.trim() ? goal : null, setGoal);

  const trimmed = goal.trim();
  // The answer (or why it stopped) is shown once, below the steps.
  const steps = activeRun?.steps.filter((s) => s.kind !== "final" && s.kind !== "error") ?? [];
  const pendingApproval = activeRun?.steps.at(-1);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Agents"
        description="Give a goal. The agent searches your files and memories, and asks before it saves anything."
      />

      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0 space-y-6">
          <form
            className="glass space-y-3 rounded-3xl p-4 sm:p-5"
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
            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={!trimmed || startMutation.isPending}
                title={`${formatEstimate(CREDIT_ESTIMATES.agentStep)} for each step`}
              >
                {startMutation.isPending ? "Running…" : "Run agent"}
              </Button>
            </div>
          </form>
          <AiNotice />

          {activeRun ? (
            <section className="space-y-4 rounded-3xl bg-surface p-5">
              <div>
                <p className="text-xs text-text-muted">
                  {STATUS_LABEL[activeRun.status] ?? activeRun.status}
                </p>
                <p className="mt-1 text-sm font-medium text-foreground">{activeRun.goal}</p>
              </div>

              <ol className="space-y-3">
                {steps.map((step) => (
                  <li key={step.index} className="rounded-2xl bg-surface-2 p-3 text-[13px]">
                    <p className="font-medium text-foreground">{stepTitle(step)}</p>
                    {"input" in step && stepText(step.input) ? (
                      <p className="mt-1 whitespace-pre-wrap text-foreground">
                        {stepText(step.input)}
                      </p>
                    ) : null}
                    {step.output && step.kind !== "approval" ? (
                      <p className="mt-2 line-clamp-6 whitespace-pre-wrap text-text-muted">
                        {step.output}
                      </p>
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
                  <ReplyText text={activeRun.result} />
                </p>
              ) : null}
            </section>
          ) : null}
        </div>
        <section className="min-w-0 space-y-3">
          <h2 className="text-[16px] font-medium text-foreground">Past runs</h2>
          {runs.isLoading ? (
            <p className="text-sm text-text-muted">Loading…</p>
          ) : runs.isError ? (
            <p className="text-sm text-danger">Couldn't load past runs.</p>
          ) : runs.data && runs.data.length > 0 ? (
            <ul className="divide-y divide-border-subtle overflow-hidden rounded-3xl bg-surface">
              {runs.data.map((run) => (
                <li key={run.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-4 px-5 py-3 text-left hover:bg-surface-2"
                    onClick={() => openMutation.mutate(run.id)}
                  >
                    <span className="truncate text-sm text-foreground">{run.goal}</span>
                    <span className="shrink-0 text-xs text-text-muted">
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
    </div>
  );
}
