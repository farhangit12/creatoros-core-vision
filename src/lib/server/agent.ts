import { createServerFn } from "@tanstack/react-start";
import { UserError } from "@/lib/errors";
import { requireUserId } from "@/lib/server/require-user";
import { and, asc, desc, eq, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agentRun, agentStep, aiGenerations } from "@/db/schema";
import { generateText, type RoutedTextResult } from "@/lib/ai/router";
import { CREDIT_ESTIMATES, creditsForTokens } from "@/lib/credits";
import { estimateTextCostMicros } from "@/lib/ai/cost";
import {
  NotAwaitingApprovalError,
  advance,
  resolveApproval,
  type AgentDeps,
  type AgentStore,
  type RunRecord,
  type RunStatus,
  type StepKind,
  type Tool,
} from "@/lib/agent/loop";
import { createLlmPlanner } from "@/lib/agent/llm-planner";
import {
  holdCredits,
  releaseCredits,
  settleCredits,
  DailyCreditCapExceededError,
  InsufficientCreditsError,
  SharedPoolError,
  type CreditHold,
} from "@/lib/server/credits";
import { createMemoryForUser, retrieveContext } from "@/lib/server/knowledge";
import { enforceAiRateLimit } from "@/lib/server/rate-limit";

// Requires drizzle/0011_ai_memory_rag_agents.sql.
// A run executes inside the request that starts/approves it, so it is bounded
// hard (few tool calls, per-call timeouts). Long-running/background agents need
// a job queue, which this project does not have yet.

const MAX_TOOL_CALLS = 4;
// Longer than the 30 s a busy AI may keep a call waiting (ai/busy.ts).
const STEP_TIMEOUT_MS = 50_000;
// The server stops any request after 5 minutes, so an older "running" run was cut off.
const CUT_OFF_AFTER_MS = 10 * 60_000;

// The allow-list: the ONLY things an agent can do. Each goes through the same
// userId-scoped helpers the UI uses, so the agent gets no extra privileges.
const searchKnowledge: Tool = {
  name: "search_knowledge",
  description: "Search the user's own indexed files and saved memories.",
  schema: z.object({ query: z.string().trim().min(1).max(500) }).strict(),
  risky: false,
  async run(userId, input) {
    const hits = await retrieveContext(userId, (input as { query: string }).query, 4);
    return hits.length
      ? hits.map((h) => `(${h.sourceType}) ${h.content}`).join("\n---\n")
      : "No relevant results.";
  },
};

const saveMemory: Tool = {
  name: "save_memory",
  description: "Save a short note to the user's long-term memory (requires the user's approval).",
  schema: z.object({ content: z.string().trim().min(1).max(2000) }).strict(),
  risky: true,
  async run(userId, input) {
    await createMemoryForUser(userId, (input as { content: string }).content);
    return "Saved to AI memory.";
  },
};

const tools = new Map<string, Tool>([searchKnowledge, saveMemory].map((t) => [t.name, t]));

function dbStore(): AgentStore {
  return {
    async getRun(userId, runId) {
      const [run] = await db
        .select()
        .from(agentRun)
        .where(and(eq(agentRun.id, runId), eq(agentRun.userId, userId)))
        .limit(1);
      if (!run) return null;
      const steps = await db
        .select()
        .from(agentStep)
        .where(and(eq(agentStep.runId, runId), eq(agentStep.userId, userId)))
        .orderBy(asc(agentStep.stepIndex))
        .limit(200);
      return {
        id: run.id,
        goal: run.goal,
        status: run.status as RunStatus,
        result: run.result,
        steps: steps.map((s) => ({
          index: s.stepIndex,
          kind: s.kind as StepKind,
          ...(s.tool ? { tool: s.tool } : {}),
          ...(s.input !== null ? { input: s.input } : {}),
          ...(s.output !== null ? { output: s.output as string } : {}),
        })),
      } satisfies RunRecord;
    },
    async addStep(userId, runId, step) {
      const [{ n } = { n: 0 }] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(agentStep)
        .where(and(eq(agentStep.runId, runId), eq(agentStep.userId, userId)));
      await db.insert(agentStep).values({
        id: crypto.randomUUID(),
        runId,
        userId,
        stepIndex: n,
        kind: step.kind,
        tool: step.tool ?? null,
        input: step.input ?? null,
        output: step.output ?? null,
      });
    },
    async setRun(userId, runId, patch) {
      await db
        .update(agentRun)
        .set({
          status: patch.status,
          ...(patch.result !== undefined ? { result: patch.result } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(agentRun.id, runId), eq(agentRun.userId, userId)));
    },
    async transition(userId, runId, from, to) {
      const rows = await db
        .update(agentRun)
        .set({ status: to, updatedAt: new Date() })
        .where(and(eq(agentRun.id, runId), eq(agentRun.userId, userId), eq(agentRun.status, from)))
        .returning({ id: agentRun.id });
      return rows.length > 0;
    },
  };
}

/** One usage row per run, so agents show up in AI Usage and count toward the shared daily allowance. */
async function recordRunUsage(userId: string, runId: string, routed: RoutedTextResult) {
  const { promptTokens, completionTokens, totalTokens } = routed.result.usage;
  const costMicros = estimateTextCostMicros(routed.provider, routed.result.usage) ?? 0;
  await db
    .insert(aiGenerations)
    .values({
      id: `agent-run:${runId}`,
      userId,
      feature: "agents",
      operation: "agent.run",
      provider: routed.provider,
      model: routed.model,
      status: "completed",
      promptTokens,
      completionTokens,
      totalTokens,
      costMicros,
      completedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: aiGenerations.id,
      set: {
        promptTokens: sql`${aiGenerations.promptTokens} + ${promptTokens}`,
        completionTokens: sql`${aiGenerations.completionTokens} + ${completionTokens}`,
        totalTokens: sql`${aiGenerations.totalTokens} + ${totalTokens}`,
        costMicros: sql`${aiGenerations.costMicros} + ${costMicros}`,
        completedAt: new Date(),
      },
      setWhere: eq(aiGenerations.userId, userId),
    });
}

function buildDeps(userId: string, runId: string): AgentDeps {
  // Each planning step holds credits first and is settled once, by the reply or by the refund.
  let hold: CreditHold | null = null;
  const takeHold = () => {
    const taken = hold;
    hold = null;
    return taken;
  };
  return {
    store: dbStore(),
    tools,
    maxToolCalls: MAX_TOOL_CALLS,
    timeoutMs: STEP_TIMEOUT_MS,
    planner: createLlmPlanner(async (messages) => {
      const routed = await generateText("chat", { messages });
      const step = takeHold();
      if (step) {
        const used = await settleCredits(step, creditsForTokens(routed.result.usage.totalTokens));
        await db
          .update(agentRun)
          .set({ creditsUsed: sql`${agentRun.creditsUsed} + ${used}` })
          .where(and(eq(agentRun.id, runId), eq(agentRun.userId, userId)));
      }
      await recordRunUsage(userId, runId, routed);
      return routed.result.content;
    }),
    // Out of credits, daily share or shared allowance => the run stops cleanly.
    async charge() {
      try {
        hold = await holdCredits(userId, CREDIT_ESTIMATES.agentStep, "agent_step");
        return true;
      } catch (error) {
        if (
          error instanceof InsufficientCreditsError ||
          error instanceof DailyCreditCapExceededError ||
          error instanceof SharedPoolError
        )
          return false;
        throw error;
      }
    },
    // A planner call that errors or times out is not billed.
    async refund() {
      const step = takeHold();
      if (step) await releaseCredits(step);
    },
  };
}

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

// Tool input is `unknown` inside the loop; it was validated by the tool's zod
// schema before being stored, so it is JSON by the time it reaches the client.
function serializeRun(run: RunRecord) {
  return {
    ...run,
    steps: run.steps.map(({ input, ...rest }) =>
      input === undefined ? rest : { ...rest, input: input as Json },
    ),
  };
}

const startSchema = z.object({ goal: z.string().trim().min(1).max(1000) }).strict();
const runIdSchema = z.object({ runId: z.string().min(1).max(100) }).strict();
const approvalSchema = z
  .object({ runId: z.string().min(1).max(100), approve: z.boolean() })
  .strict();

export const startAgentRun = createServerFn({ method: "POST" })
  .validator((input: unknown) => startSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await enforceAiRateLimit(userId);
    const runId = crypto.randomUUID();
    await db.insert(agentRun).values({ id: runId, userId, goal: data.goal });
    return serializeRun(await advance(buildDeps(userId, runId), userId, runId));
  });

export const resolveAgentApproval = createServerFn({ method: "POST" })
  .validator((input: unknown) => approvalSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    await enforceAiRateLimit(userId);
    try {
      const run = await resolveApproval(
        buildDeps(userId, data.runId),
        userId,
        data.runId,
        data.approve,
      );
      if (!run) throw new UserError("Run not found.");
      return serializeRun(run);
    } catch (error) {
      if (error instanceof NotAwaitingApprovalError)
        throw new UserError("This run is not waiting for approval.");
      throw error;
    }
  });

export const getAgentRun = createServerFn({ method: "GET" })
  .validator((input: unknown) => runIdSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const run = await dbStore().getRun(userId, data.runId);
    if (!run) throw new UserError("Run not found.");
    return serializeRun(run);
  });

export const listAgentRuns = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
  await db
    .update(agentRun)
    .set({ status: "failed", result: "The run was cut off before it finished. Start it again." })
    .where(
      and(
        eq(agentRun.userId, userId),
        eq(agentRun.status, "running"),
        lt(agentRun.updatedAt, new Date(Date.now() - CUT_OFF_AFTER_MS)),
      ),
    );
  return db
    .select({
      id: agentRun.id,
      goal: agentRun.goal,
      status: agentRun.status,
      createdAt: agentRun.createdAt,
    })
    .from(agentRun)
    .where(eq(agentRun.userId, userId))
    .orderBy(desc(agentRun.createdAt))
    .limit(20);
});
