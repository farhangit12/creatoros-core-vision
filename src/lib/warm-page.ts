import type { QueryClient } from "@tanstack/react-query";
import { allPages } from "@/lib/all-pages";
import { loadLibrary } from "@/lib/library";
import { listAgentRuns } from "@/lib/server/agent";
import { getAnalytics } from "@/lib/server/analytics";
import { getUsageSummary, listGenerations } from "@/lib/server/ai/ai-usage";
import { listConversations } from "@/lib/server/ai/chat";
import { getCreditBalance } from "@/lib/server/credits";
import { getStorageUse, listFiles } from "@/lib/server/files";
import { listIndexedFiles, listMemories } from "@/lib/server/knowledge";
import { listPlannerItems } from "@/lib/server/planner";
import { listProjects } from "@/lib/server/projects";
import { getUserProfile } from "@/lib/server/settings";

/** The same keys the pages use, so a page finds its data already loaded or on the way. */
const queries = {
  "credit-balance": () => getCreditBalance(),
  "storage-use": () => getStorageUse(),
  "ai-chat-conversations": () => allPages((offset) => listConversations({ data: { offset } })),
  projects: () => allPages((offset) => listProjects({ data: { offset } })),
  files: () => allPages((offset) => listFiles({ data: { offset } })),
  "planner-items": () => allPages((offset) => listPlannerItems({ data: { offset } })),
  library: loadLibrary,
  "ai-memories": () => listMemories(),
  "indexed-files": () => listIndexedFiles(),
  "agent-runs": () => listAgentRuns(),
  "ai-usage-generations": () => listGenerations({ data: { limit: 200 } }),
  "ai-usage-summary": () => getUsageSummary(),
  "user-profile": () => getUserProfile(),
};

const pages: Record<string, (keyof typeof queries)[]> = {
  "/chat": ["ai-chat-conversations", "credit-balance"],
  "/script-studio": ["credit-balance"],
  "/image-studio": ["credit-balance", "projects"],
  "/thumbnail-studio": ["credit-balance"],
  "/ai-memory": ["ai-memories", "files", "indexed-files"],
  "/knowledge-base": ["files", "indexed-files"],
  "/projects": ["projects"],
  "/files": ["files", "projects"],
  "/content-planner": ["planner-items", "projects"],
  "/library": ["library"],
  "/agents": ["agent-runs"],
  "/ai-usage": ["ai-usage-generations", "ai-usage-summary", "credit-balance"],
  "/billing": ["credit-balance", "storage-use"],
  "/settings": ["user-profile"],
  "/profile": ["user-profile"],
};

/** Data a person just had is good enough to open a page with; the page itself refreshes it. */
const FRESH_MS = 60_000;

export function warmPage(client: QueryClient, path: string) {
  for (const key of pages[path] ?? [])
    void client.prefetchQuery({
      queryKey: [key],
      queryFn: queries[key] as () => Promise<unknown>,
      staleTime: FRESH_MS,
    });
  if (path === "/analytics") {
    void client.prefetchQuery({
      queryKey: ["analytics", 30],
      queryFn: () => getAnalytics({ data: { days: 30 } }),
      staleTime: FRESH_MS,
    });
    void client.prefetchQuery({
      queryKey: ["credit-balance"],
      queryFn: queries["credit-balance"],
      staleTime: FRESH_MS,
    });
  }
}
