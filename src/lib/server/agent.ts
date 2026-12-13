import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auth } from "@/lib/auth";
import { agentRun, agentStep } from "@/db/schema";
import { generateText } from "@/lib/ai/router";
import { CREDIT_COSTS } from "@/lib/credits";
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
  checkAndReserveCredits,
  deductCredits,
  refundCredits,
  DailyCreditCapExceededError,
  InsufficientCreditsError,
} from "@/lib/server/credits";
import { createMemoryForUser, retrieveContext } from "@/lib/server/knowledge";
import { enforceAiRateLimit } from "@/lib/server/rate-limit";

// Requires drizzle/0011_ai_memory_rag_agents.sql.
// A run executes inside the request that starts/approves it, so it is bounded
// hard (few tool calls, per-call timeouts). Long-running/background agents need
// a job queue, which this project does not have yet.

const MAX_TOOL_CALLS = 4;
const STEP_TIMEOUT_MS = 25_000;

async function requireUserId(): Promise<string> {
  const session = await auth.api.getSession({ headers: getRequest().headers });
  if (!session) throw new Error("Not authenticated.");
  return session.user.id;
}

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
    const row = await createMemoryForUser(userId, (input as { content: string }).content);
    return `Saved memory ${row.id}`;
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

function buildDeps(userId: string, runId: string): AgentDeps {
  const cost = CREDIT_COSTS.agentStep;
  return {
    store: dbStore(),
    tools,
    maxToolCalls: MAX_TOOL_CALLS,
    timeoutMs: STEP_TIMEOUT_MS,
    planner: createLlmPlanner(
      async (messages) => (await generateText("chat", { messages })).result.content,
    ),
    // Metered per planner call. Out of credits / daily cap => run stops cleanly.
    async charge() {
      try {
        await checkAndReserveCredits(userId, cost);
        await deductCredits({ userId, cost, reason: "agent_step" });
      } catch (error) {
        if (
          error instanceof InsufficientCreditsError ||
          error instanceof DailyCreditCapExceededError
        )
          return false;
        throw error;
      }
      await db
        .update(agentRun)
        .set({ creditsUsed: sql`${agentRun.creditsUsed} + ${cost}` })
        .where(and(eq(agentRun.id, runId), eq(agentRun.userId, userId)));
      return true;
    },
    // A planner call that errors or times out is not billed: give the step's credits back.
    async refund() {
      await refundCredits({ userId, cost, reason: "agent_step_refund" });
      await db
        .update(agentRun)
        .set({ creditsUsed: sql`${agentRun.creditsUsed} - ${cost}` })
        .where(and(eq(agentRun.id, runId), eq(agentRun.userId, userId)));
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
    try {
      const run = await resolveApproval(
        buildDeps(userId, data.runId),
        userId,
        data.runId,
        data.approve,
      );
      if (!run) throw new Error("Run not found.");
      return serializeRun(run);
    } catch (error) {
      if (error instanceof NotAwaitingApprovalError)
        throw new Error("This run is not waiting for approval.");
      throw error;
    }
  });

export const getAgentRun = createServerFn({ method: "GET" })
  .validator((input: unknown) => runIdSchema.parse(input))
  .handler(async ({ data }) => {
    const userId = await requireUserId();
    const run = await dbStore().getRun(userId, data.runId);
    if (!run) throw new Error("Run not found.");
    return serializeRun(run);
  });

export const listAgentRuns = createServerFn({ method: "GET" }).handler(async () => {
  const userId = await requireUserId();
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
