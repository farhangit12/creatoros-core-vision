import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  type AgentDeps,
  type AgentStore,
  NotAwaitingApprovalError,
  type Planner,
  type RunRecord,
  type RunStatus,
  type StepRecord,
  type Tool,
  advance,
  resolveApproval,
} from "./loop";
import { mockPlanner } from "./mock-planner";

// In-memory store with the same contract as the Prisma one.
function memoryStore() {
  const runs = new Map<string, RunRecord & { userId: string }>();
  runs.set("r1", { id: "r1", userId: "u1", goal: "plan my week", status: "running", steps: [] });
  const own = (u: string, id: string) => (runs.get(id)?.userId === u ? runs.get(id)! : null);
  const store: AgentStore = {
    async getRun(u, id) {
      const r = own(u, id);
      return r ? structuredClone(r) : null;
    },
    async addStep(u, id, s) {
      const r = own(u, id)!;
      r.steps.push({ ...s, index: r.steps.length } as StepRecord);
    },
    async setRun(u, id, p) {
      const r = own(u, id)!;
      r.status = p.status;
      if (p.result !== undefined) r.result = p.result;
    },
    async transition(u, id, from, to) {
      const r = own(u, id);
      if (!r || r.status !== from) return false;
      r.status = to as RunStatus;
      return true;
    },
  };
  return { store, runs };
}

const safeTool = (run = vi.fn(async () => "found stuff")): Tool => ({
  name: "search_knowledge",
  description: "search",
  schema: z.object({ query: z.string() }).strict(),
  risky: false,
  run,
});
const riskyTool = (run = vi.fn(async () => "saved")): Tool => ({
  name: "save_memory",
  description: "save",
  schema: z.object({ title: z.string() }).strict(),
  risky: true,
  run,
});

const deps = (over: Partial<AgentDeps> & { planner: Planner }, store: AgentStore): AgentDeps => ({
  store,
  tools: new Map([safeTool(), riskyTool()].map((t) => [t.name, t])),
  charge: async () => true,
  ...over,
});

describe("agent loop", () => {
  it("runs tool -> final and records a full trace", async () => {
    const { store } = memoryStore();
    const run = await advance(deps({ planner: mockPlanner }, store), "u1", "r1");
    expect(run.status).toBe("succeeded");
    expect(run.steps.map((s) => s.kind)).toEqual(["tool_call", "tool_result", "final"]);
    expect(run.result).toContain("MOCK AGENT");
  });

  it("rejects unknown tools, invalid planner output, and invalid tool input", async () => {
    for (const bad of [
      { type: "tool", tool: "rm_rf", input: {} },
      { nope: true },
      { type: "tool", tool: "search_knowledge", input: { query: 5 } },
      { type: "tool", tool: "search_knowledge", input: { query: "x", extra: 1 } },
    ]) {
      const { store } = memoryStore();
      const run = await advance(deps({ planner: { next: async () => bad } }, store), "u1", "r1");
      expect(run.status).toBe("failed");
    }
  });

  it("stops at the tool-call limit", async () => {
    const { store } = memoryStore();
    const planner: Planner = {
      next: async () => ({ type: "tool", tool: "search_knowledge", input: { query: "again" } }),
    };
    const run = await advance(deps({ planner, maxToolCalls: 3 }, store), "u1", "r1");
    expect(run.status).toBe("failed");
    expect(run.result).toBe("Step limit reached");
    expect(run.steps.filter((s) => s.kind === "tool_call")).toHaveLength(3);
  });

  it("fails without calling the planner when out of credits", async () => {
    const { store } = memoryStore();
    const next = vi.fn();
    const run = await advance(
      deps({ planner: { next }, charge: async () => false }, store),
      "u1",
      "r1",
    );
    expect(run.result).toBe("Insufficient credits");
    expect(next).not.toHaveBeenCalled();
  });

  it("refunds and fails when the planner throws or times out", async () => {
    const { store } = memoryStore();
    const refund = vi.fn(async () => {});
    const run = await advance(
      deps({ planner: { next: () => new Promise(() => {}) }, refund, timeoutMs: 20 }, store),
      "u1",
      "r1",
    );
    expect(run.result).toBe("Planner failed");
    expect(refund).toHaveBeenCalledTimes(1);
  });

  it("a failing tool is reported to the planner without leaking internals", async () => {
    const { store } = memoryStore();
    const boom = safeTool(
      vi.fn(async () => {
        throw new Error("db password=hunter2");
      }),
    );
    const run = await advance(
      { ...deps({ planner: mockPlanner }, store), tools: new Map([[boom.name, boom]]) },
      "u1",
      "r1",
    );
    const result = run.steps.find((s) => s.kind === "tool_result")!;
    expect(result.output).toBe("ERROR: tool failed");
    expect(JSON.stringify(run)).not.toContain("hunter2");
  });

  it("redacts PII/secrets in tool output before persisting the trace", async () => {
    const { store } = memoryStore();
    const leaky = safeTool(vi.fn(async () => "contact a@b.com key sk-abcdefghijklmnopqrstuv"));
    const run = await advance(
      { ...deps({ planner: mockPlanner }, store), tools: new Map([[leaky.name, leaky]]) },
      "u1",
      "r1",
    );
    const out = run.steps.find((s) => s.kind === "tool_result")!.output!;
    expect(out).toContain("[email]");
    expect(out).toContain("[secret]");
  });

  it("is invisible to other users (ownership)", async () => {
    const { store } = memoryStore();
    await expect(advance(deps({ planner: mockPlanner }, store), "intruder", "r1")).rejects.toThrow(
      "run not found",
    );
    expect(
      await resolveApproval(deps({ planner: mockPlanner }, store), "intruder", "r1", true),
    ).toBeNull();
  });
});

describe("human-in-the-loop approval", () => {
  const savePlanner: Planner = {
    next: async ({ history }) =>
      history.some((s) => s.kind === "tool_call" && s.tool === "save_memory")
        ? { type: "final", text: "done" }
        : { type: "tool", tool: "save_memory", input: { title: "x" } },
  };

  it("pauses before a risky tool and does NOT run it", async () => {
    const { store } = memoryStore();
    const run = vi.fn(async () => "saved");
    const d = {
      ...deps({ planner: savePlanner }, store),
      tools: new Map([["save_memory", riskyTool(run)]]),
    };
    const paused = await advance(d, "u1", "r1");
    expect(paused.status).toBe("awaiting_approval");
    expect(run).not.toHaveBeenCalled();
  });

  it("approve runs the tool once and continues to completion; replay is refused", async () => {
    const { store } = memoryStore();
    const run = vi.fn(async () => "saved");
    const d = {
      ...deps({ planner: savePlanner }, store),
      tools: new Map([["save_memory", riskyTool(run)]]),
    };
    await advance(d, "u1", "r1");
    const done = await resolveApproval(d, "u1", "r1", true);
    expect(done?.status).toBe("succeeded");
    expect(run).toHaveBeenCalledTimes(1);
    await expect(resolveApproval(d, "u1", "r1", true)).rejects.toBeInstanceOf(
      NotAwaitingApprovalError,
    );
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("reject never runs the tool", async () => {
    const { store } = memoryStore();
    const run = vi.fn(async () => "saved");
    const d = {
      ...deps({ planner: savePlanner }, store),
      tools: new Map([["save_memory", riskyTool(run)]]),
    };
    await advance(d, "u1", "r1");
    const done = await resolveApproval(d, "u1", "r1", false);
    expect(done?.status).toBe("rejected");
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses approval when nothing is pending", async () => {
    const { store } = memoryStore();
    const d = deps({ planner: mockPlanner }, store);
    await advance(d, "u1", "r1"); // already succeeded
    await expect(resolveApproval(d, "u1", "r1", true)).rejects.toBeInstanceOf(
      NotAwaitingApprovalError,
    );
  });
});
