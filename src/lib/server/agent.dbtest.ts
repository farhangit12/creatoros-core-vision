import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ userId: "", generate: vi.fn() }));
vi.mock("@/lib/server/require-user", () => ({ requireUserId: async () => h.userId }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate = (input: unknown) => input;
    const builder = {
      validator: (fn: typeof validate) => ((validate = fn), builder),
      handler: (fn: (ctx: { data: unknown }) => unknown) => async (opts?: { data: unknown }) =>
        fn({ data: validate(opts?.data) }),
    };
    return builder;
  },
}));
vi.mock("@/lib/server/polar-sync", () => ({ syncPolarSubscriptionState: vi.fn() }));
vi.mock("@/lib/server/email", () => ({ sendLimitWarningEmail: vi.fn() }));
vi.mock("@/lib/server/rate-limit", () => ({ enforceAiRateLimit: vi.fn() }));
vi.mock("@/lib/server/knowledge", () => ({
  retrieveContext: async () => [],
  createMemoryForUser: vi.fn(),
}));
vi.mock("@/lib/ai/router", async (original) => ({
  ...(await original<typeof import("@/lib/ai/router")>()),
  generateText: h.generate,
}));

import { db } from "@/db";
import * as s from "@/db/schema";
import { startAgentRun } from "./agent";
import { getOrInitCreditAccount } from "./credits";

const reply = (decision: unknown, totalTokens: number) => ({
  result: {
    content: JSON.stringify(decision),
    finishReason: "stop",
    usage: { promptTokens: totalTokens - 100, completionTokens: 100, totalTokens },
  },
  provider: "groq",
  model: "m",
  fellBack: false,
});
const search = { type: "tool", tool: "search_knowledge", input: { query: "tips" } };

beforeEach(async () => {
  h.userId = `agent-${crypto.randomUUID()}`;
  h.generate.mockReset();
  await db
    .insert(s.user)
    .values({ id: h.userId, name: "T", email: `${h.userId}@example.test`, updatedAt: new Date() });
});
afterEach(async () => {
  await db.delete(s.user).where(eq(s.user.id, h.userId));
});

const usage = () => db.select().from(s.aiGenerations).where(eq(s.aiGenerations.userId, h.userId));

it("charges each step by its tokens and records one usage row for the run", async () => {
  h.generate
    .mockResolvedValueOnce(reply(search, 1_500))
    .mockResolvedValueOnce(reply({ type: "final", text: "done" }, 800));
  const run = await startAgentRun({ data: { goal: "find tips" } });
  expect(run.status).toBe("succeeded");
  expect((await getOrInitCreditAccount(h.userId)).balance).toBe(200 - 2 - 1);
  expect(await usage()).toMatchObject([
    { feature: "agents", operation: "agent.run", totalTokens: 2_300, promptTokens: 2_100 },
  ]);
  const [row] = await db.select().from(s.agentRun).where(eq(s.agentRun.id, run.id));
  expect(row?.creditsUsed).toBe(3);
});

it("charges nothing for a step whose AI call fails", async () => {
  h.generate.mockRejectedValue(new Error("down"));
  const run = await startAgentRun({ data: { goal: "find tips" } });
  expect(run.status).toBe("failed");
  expect((await getOrInitCreditAccount(h.userId)).balance).toBe(200);
  expect(await usage()).toHaveLength(0);
});
