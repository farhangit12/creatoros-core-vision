import type { Planner, StepRecord } from "./loop";

// MOCK planner (no LLM): deterministic rules so the loop, tools and approval
// flow can run end-to-end offline. A real LLM planner implements the same
// `Planner` interface once keys exist.
export const mockPlanner: Planner = {
  async next({ goal, history }) {
    const called = (name: string) =>
      history.some((s: StepRecord) => s.kind === "tool_call" && s.tool === name);
    if (!called("search_knowledge")) {
      return { type: "tool", tool: "search_knowledge", input: { query: goal.slice(0, 500) } };
    }
    if (/\b(remember|save|note)\b/i.test(goal) && !called("save_memory")) {
      return {
        type: "tool",
        tool: "save_memory",
        input: { title: goal.slice(0, 100), content: goal.slice(0, 4000), category: "agent" },
      };
    }
    const found =
      history.filter((s) => s.kind === "tool_result" && s.tool === "search_knowledge").at(-1)
        ?.output ?? "";
    return {
      type: "final",
      text: `[MOCK AGENT — no real model] Looked through your knowledge base: ${found.slice(0, 300) || "nothing relevant"}`,
    };
  },
};
