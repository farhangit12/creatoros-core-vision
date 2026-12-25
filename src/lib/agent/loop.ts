import { z } from "zod";
import { redactPii, sanitizeOutput } from "@/lib/ai/guardrails";
import { withTimeout } from "@/lib/ai/router";

// Agent loop: plan -> act -> observe, with hard limits, an allow-listed tool
// registry, human approval for risky tools, and a persisted trace of every step.
// The planner is a model, so it is UNTRUSTED (Rule 14): its
// decisions are schema-checked, tools must be on the allow-list, tool input is
// re-validated, and anything with side effects waits for the user's approval.

export type StepKind = "tool_call" | "tool_result" | "approval" | "final" | "error";
export type StepRecord = {
  index: number;
  kind: StepKind;
  tool?: string;
  input?: unknown;
  output?: string;
};
export type RunStatus = "running" | "awaiting_approval" | "succeeded" | "failed" | "rejected";
export type RunRecord = {
  id: string;
  goal: string;
  status: RunStatus;
  result?: string | null;
  steps: StepRecord[];
};

// Every method is scoped by userId (Rule 6).
export interface AgentStore {
  getRun(userId: string, runId: string): Promise<RunRecord | null>;
  addStep(userId: string, runId: string, step: Omit<StepRecord, "index">): Promise<void>;
  setRun(
    userId: string,
    runId: string,
    patch: { status: RunStatus; result?: string },
  ): Promise<void>;
  /** Atomic compare-and-set on status; false if another caller already moved it. */
  transition(userId: string, runId: string, from: RunStatus, to: RunStatus): Promise<boolean>;
}

export type Tool = {
  name: string;
  description: string;
  schema: z.ZodType<unknown>;
  /** Side effects → needs explicit human approval before running. */
  risky: boolean;
  run(userId: string, input: unknown): Promise<string>;
};

export interface Planner {
  next(state: {
    goal: string;
    history: StepRecord[];
    tools: { name: string; description: string }[];
  }): Promise<unknown>;
}

export type AgentDeps = {
  store: AgentStore;
  planner: Planner;
  tools: Map<string, Tool>;
  /** Meters one planner call (Rule 26); false = out of credits. */
  charge: () => Promise<boolean>;
  refund?: () => Promise<void>;
  maxToolCalls?: number;
  timeoutMs?: number;
};

export class NotAwaitingApprovalError extends Error {}

const decisionSchema = z.union([
  z.object({ type: z.literal("tool"), tool: z.string().max(100), input: z.unknown() }).strict(),
  z.object({ type: z.literal("final"), text: z.string().max(20_000) }).strict(),
]);

const MAX_OUTPUT = 2000;
const OUT_OF_CREDITS =
  "Your credits, today's share or the app's free AI allowance is used up. Nothing was charged for this step.";
const NO_ANSWER =
  "The AI is busy or didn't answer in time. Nothing was charged for this step. Try again in a minute.";
const UNUSABLE_STEP =
  "The AI chose a step that can't be done, so the run stopped. Try again, or put the goal in other words.";
const STEP_LIMIT = "The run used all its steps before it had an answer. Try a smaller goal.";
const DEFAULT_MAX_TOOL_CALLS = 6;
const DEFAULT_TIMEOUT_MS = 15_000;

async function stop(
  deps: AgentDeps,
  userId: string,
  runId: string,
  status: "failed",
  message: string,
) {
  await deps.store.addStep(userId, runId, { kind: "error", output: message });
  await deps.store.setRun(userId, runId, { status, result: message });
  return (await deps.store.getRun(userId, runId))!;
}

async function runTool(deps: AgentDeps, userId: string, runId: string, tool: Tool, input: unknown) {
  await deps.store.addStep(userId, runId, { kind: "tool_call", tool: tool.name, input });
  let output: string;
  try {
    output = await withTimeout(
      tool.run(userId, input),
      deps.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      `tool ${tool.name}`,
    );
  } catch {
    output = "This step didn't work."; // no internals leaked to the planner/trace (Rule 9)
  }
  await deps.store.addStep(userId, runId, {
    kind: "tool_result",
    tool: tool.name,
    output: redactPii(sanitizeOutput(output, MAX_OUTPUT)),
  });
}

export async function advance(deps: AgentDeps, userId: string, runId: string): Promise<RunRecord> {
  const maxCalls = deps.maxToolCalls ?? DEFAULT_MAX_TOOL_CALLS;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  for (;;) {
    const run = await deps.store.getRun(userId, runId);
    if (!run) throw new Error("run not found");
    if (run.status !== "running") return run;

    // After the last allowed step the planner gets no tools: it has to answer with what it found.
    const usedUp = run.steps.filter((s) => s.kind === "tool_call").length >= maxCalls;
    if (!(await deps.charge())) return stop(deps, userId, runId, "failed", OUT_OF_CREDITS);

    let raw: unknown;
    try {
      raw = await withTimeout(
        deps.planner.next({
          goal: run.goal,
          history: run.steps,
          tools: usedUp
            ? []
            : [...deps.tools.values()].map((t) => ({ name: t.name, description: t.description })),
        }),
        timeoutMs,
        "planner",
      );
    } catch {
      await deps.refund?.();
      return stop(deps, userId, runId, "failed", NO_ANSWER);
    }

    const decision = decisionSchema.safeParse(raw);
    if (!decision.success) return stop(deps, userId, runId, "failed", UNUSABLE_STEP);

    if (decision.data.type === "final") {
      const text = sanitizeOutput(decision.data.text, 4000);
      await deps.store.addStep(userId, runId, { kind: "final", output: text });
      await deps.store.setRun(userId, runId, { status: "succeeded", result: text });
      return (await deps.store.getRun(userId, runId))!;
    }

    if (usedUp) return stop(deps, userId, runId, "failed", STEP_LIMIT);
    const tool = deps.tools.get(decision.data.tool); // allow-list lookup
    if (!tool) return stop(deps, userId, runId, "failed", UNUSABLE_STEP);
    const input = tool.schema.safeParse(decision.data.input);
    if (!input.success) return stop(deps, userId, runId, "failed", UNUSABLE_STEP);

    if (tool.risky) {
      await deps.store.addStep(userId, runId, {
        kind: "approval",
        tool: tool.name,
        input: input.data,
        output: "pending",
      });
      await deps.store.setRun(userId, runId, { status: "awaiting_approval" });
      return (await deps.store.getRun(userId, runId))!;
    }
    await runTool(deps, userId, runId, tool, input.data);
  }
}

export async function resolveApproval(
  deps: AgentDeps,
  userId: string,
  runId: string,
  approve: boolean,
): Promise<RunRecord | null> {
  const run = await deps.store.getRun(userId, runId);
  if (!run) return null;
  const pending = run.steps.at(-1);
  if (
    run.status !== "awaiting_approval" ||
    pending?.kind !== "approval" ||
    pending.output !== "pending"
  ) {
    throw new NotAwaitingApprovalError();
  }
  // Atomic claim: a double-click / replay can't run the tool twice.
  if (
    !(await deps.store.transition(
      userId,
      runId,
      "awaiting_approval",
      approve ? "running" : "rejected",
    ))
  ) {
    throw new NotAwaitingApprovalError();
  }

  await deps.store.addStep(userId, runId, {
    kind: "approval",
    ...(pending.tool ? { tool: pending.tool } : {}),
    output: approve ? "approved" : "rejected",
  });
  if (!approve) {
    await deps.store.setRun(userId, runId, {
      status: "rejected",
      result: "You said no, so it stopped.",
    });
    return deps.store.getRun(userId, runId);
  }

  // Re-validate against the allow-list/schema: the stored step is not trusted blindly.
  const tool = deps.tools.get(pending.tool ?? "");
  const input = tool?.schema.safeParse(pending.input);
  if (!tool || !input?.success) return stop(deps, userId, runId, "failed", UNUSABLE_STEP);

  await runTool(deps, userId, runId, tool, input.data);
  return advance(deps, userId, runId);
}
