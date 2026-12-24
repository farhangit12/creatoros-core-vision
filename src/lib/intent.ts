/**
 * Command bar matching. Pure and local: no network, no AI call, no credits.
 * Targets only open places. None of them changes or deletes anything.
 */
export type Target = {
  id: string;
  label: string;
  hint: string;
  to: string;
  search?: Record<string, string>;
  keywords: readonly string[];
};

export const TARGETS: readonly Target[] = [
  {
    id: "chat",
    label: "Start an AI chat",
    hint: "AI Chat",
    to: "/chat",
    keywords: ["ask", "talk", "idea", "ideas", "brainstorm", "assistant", "rewrite", "new"],
  },
  {
    id: "script",
    label: "Write a script",
    hint: "Script Studio",
    to: "/script-studio",
    keywords: ["studio", "draft", "video", "outline", "hook", "story", "generate"],
  },
  {
    id: "image",
    label: "Create an image",
    hint: "Image Studio",
    to: "/image-studio",
    keywords: ["studio", "picture", "photo", "art", "visual", "generate", "draw", "make"],
  },
  {
    id: "thumbnail",
    label: "Make a thumbnail",
    hint: "Thumbnail Studio",
    to: "/thumbnail-studio",
    keywords: ["studio", "cover", "youtube", "create", "generate"],
  },
  {
    id: "create-project",
    label: "Create a project",
    hint: "Projects",
    to: "/projects",
    keywords: ["new", "start", "campaign", "series", "client"],
  },
  {
    id: "upload",
    label: "Upload a file",
    hint: "Files",
    to: "/files",
    keywords: ["asset", "footage", "import", "add"],
  },
  {
    id: "dashboard",
    label: "Go to Home",
    hint: "Home",
    to: "/dashboard",
    keywords: ["dashboard", "start"],
  },
  {
    id: "projects",
    label: "Open projects",
    hint: "Projects",
    to: "/projects",
    keywords: ["campaigns", "clients", "recent"],
  },
  {
    id: "files",
    label: "Open files",
    hint: "Files",
    to: "/files",
    keywords: ["assets", "uploads"],
  },
  {
    id: "planner",
    label: "Plan content",
    hint: "Content Planner",
    to: "/content-planner",
    keywords: ["planner", "calendar", "schedule", "publish", "week", "month"],
  },
  {
    id: "library",
    label: "Open library",
    hint: "Library",
    to: "/library",
    keywords: ["history", "creations", "past", "previous"],
  },
  {
    id: "memory",
    label: "Open AI Memory",
    hint: "AI Memory",
    to: "/ai-memory",
    keywords: ["remember", "brain", "notes"],
  },
  {
    id: "knowledge",
    label: "Open knowledge base",
    hint: "Knowledge Base",
    to: "/knowledge-base",
    keywords: ["index", "search", "documents"],
  },
  {
    id: "agents",
    label: "Run an agent",
    hint: "Agents",
    to: "/agents",
    keywords: ["agents", "goal", "open"],
  },
  {
    id: "credits",
    label: "Check credits and usage",
    hint: "AI usage",
    to: "/ai-usage",
    keywords: ["credit", "balance", "spent", "cost"],
  },
  {
    id: "billing",
    label: "See plans and billing",
    hint: "Billing",
    to: "/billing",
    keywords: ["plan", "pay", "payment", "upgrade", "invoice", "subscription"],
  },
  {
    id: "settings",
    label: "Open settings",
    hint: "Settings",
    to: "/settings",
    keywords: ["theme", "dark", "light", "preferences", "security", "notifications"],
  },
  {
    id: "personalise",
    label: "Personalise the AI",
    hint: "Personalisation",
    to: "/settings",
    search: { section: "Personalisation" },
    keywords: ["instructions", "preferences", "custom", "tone", "about"],
  },
  {
    id: "profile",
    label: "Edit profile",
    hint: "Profile",
    to: "/profile",
    keywords: ["account", "name", "avatar", "open"],
  },
  {
    id: "help",
    label: "Get help",
    hint: "Help & FAQ",
    to: "/help",
    keywords: ["faq", "support", "question"],
  },
  {
    id: "analytics",
    label: "Open analytics",
    hint: "Analytics",
    to: "/analytics",
    keywords: ["stats", "overview", "numbers", "activity", "recent"],
  },
];

const FILLER = new Set(
  "a an and the to of in on for my me i is are it with about please can you do how what many show take".split(
    " ",
  ),
);

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w && !FILLER.has(w));

const index = TARGETS.map((target) => ({
  target,
  label: words(target.label),
  extra: [...words(target.hint), ...target.keywords],
}));

/**
 * Best matches first. `sure` is false when the best match explains less than
 * half of the words typed: only then does the bar offer the AI as well.
 */
export function matchCommand(query: string, limit = 5): { targets: Target[]; sure: boolean } {
  const typed = words(query);
  if (typed.length === 0) return { targets: [], sure: true };
  const scored = index
    .map(({ target, label, extra }) => {
      let score = 0;
      let hits = 0;
      for (const w of typed) {
        const points = label.some((x) => x.startsWith(w))
          ? 3
          : extra.includes(w)
            ? 3
            : extra.some((x) => x.startsWith(w))
              ? 2
              : 0;
        if (points) hits += 1;
        score += points;
      }
      return { target, score, hits };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);
  return {
    targets: scored.slice(0, limit).map((s) => s.target),
    sure: (scored[0]?.hits ?? 0) / typed.length >= 0.5,
  };
}

/** Up to `limit` items whose name contains the whole query. */
export function matchNames<T extends { name: string }>(items: T[], query: string, limit = 3): T[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return items.filter((item) => item.name.toLowerCase().includes(q)).slice(0, limit);
}

/** Opens the bar from anywhere (top bar search, its own small button, the shortcut). */
export const OPEN_EVENT = "open-command-bar";
export const openCommandBar = () => window.dispatchEvent(new Event(OPEN_EVENT));
