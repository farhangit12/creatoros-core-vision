import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  chat: vi.fn(),
  charged: vi.fn(),
}));

// A db stub where every chained call resolves to one generic row.
function dbChain(): unknown {
  const row = { id: "row1", title: null, role: "user", content: "hi", metadata: null };
  const handler: ProxyHandler<() => void> = {
    get(_t, prop) {
      if (prop === "then") return (resolve: (v: unknown) => void) => resolve([row]);
      return dbChain();
    },
    apply: () => dbChain(),
  };
  return new Proxy(() => undefined, handler);
}

vi.mock("@/db", () => ({ db: dbChain() }));
vi.mock("@/lib/auth", () => ({ auth: {} }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    validator: () => ({ handler: () => undefined }),
    handler: () => undefined,
  }),
}));
vi.mock("@tanstack/react-start/server", () => ({ getRequest: () => ({ headers: new Headers() }) }));
vi.mock("@/lib/ai/text-service", () => ({ chat: h.chat }));
vi.mock("@/lib/ai/router", () => ({ generateText: vi.fn() }));
vi.mock("@/lib/ai/summarize", () => ({ summarizeDropped: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/server/knowledge", () => ({
  buildRetrievalContext: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/lib/server/ai/chat-attachments", () => ({ buildAttachmentContext: vi.fn() }));
vi.mock("@/lib/server/files-storage", () => ({ createUploadSignature: vi.fn() }));
vi.mock("@/lib/server/rate-limit", () => ({
  enforceAiRateLimit: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/server/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));
vi.mock("@/lib/server/credits", () => ({
  getOrInitCreditAccount: vi.fn().mockResolvedValue({ planId: "free", balance: 100 }),
  // Same contract as the real one (see security.dbtest.ts): a charge only stands if the work succeeds.
  withCredits: async (_userId: string, _cost: number, work: () => Promise<unknown>) => {
    const result = await work();
    h.charged();
    return result;
  },
}));

import { GenerationCancelledError } from "@/lib/ai/providers/types";
import { runChatTurn } from "./chat";

const generation = {
  id: "g1",
  conversationId: "c1",
  feature: "chat",
  operation: "chat",
  provider: "groq",
  model: "m",
  status: "completed",
  input: {},
  output: {},
  errorMessage: null,
  usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
  costCents: 0,
  costMicros: 0,
  durationMs: 1,
  createdAt: new Date().toISOString(),
  completedAt: new Date().toISOString(),
};

beforeEach(() => {
  h.chat.mockReset();
  h.charged.mockReset();
});

describe("runChatTurn when the user stops", () => {
  it("charges nothing when the model call is cancelled", async () => {
    h.chat.mockRejectedValue(new GenerationCancelledError());
    await expect(
      runChatTurn("u1", { content: "hi" }, undefined, new AbortController().signal),
    ).rejects.toBeInstanceOf(GenerationCancelledError);
    expect(h.charged).not.toHaveBeenCalled();
  });

  it("charges nothing when Stop lands just as the model finishes", async () => {
    const controller = new AbortController();
    h.chat.mockImplementation(async () => {
      controller.abort();
      return { message: { role: "assistant", content: "done" }, generation };
    });
    await expect(
      runChatTurn("u1", { content: "hi" }, undefined, controller.signal),
    ).rejects.toBeInstanceOf(GenerationCancelledError);
    expect(h.charged).not.toHaveBeenCalled();
  });

  it("still charges once for a normal completed reply (control)", async () => {
    h.chat.mockResolvedValue({ message: { role: "assistant", content: "done" }, generation });
    await runChatTurn("u1", { content: "hi" }, undefined, new AbortController().signal);
    expect(h.charged).toHaveBeenCalledTimes(1);
  });
});
