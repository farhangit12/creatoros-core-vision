/**
 * Home command bar intent matching. Pure and local: no network, no AI call,
 * no credits. A typed command is matched against a fixed list of places and
 * actions; the best match can also bring one dashboard panel to the front.
 */
export type PanelId = "quick" | "continue" | "projects" | "activity" | "stats";

export const DEFAULT_ORDER: readonly PanelId[] = [
  "quick",
  "continue",
  "projects",
  "activity",
  "stats",
];

export type Target = {
  id: string;
  label: string;
  hint: string;
  to: string;
  keywords: readonly string[];
  panel?: PanelId;
};

export const TARGETS: readonly Target[] = [
  {
    id: "chat",
    label: "Start an AI chat",
    hint: "Think out loud, rewrite, research",
    to: "/chat",
    keywords: ["chat", "ask", "talk", "idea", "ideas", "brainstorm", "ai", "assistant", "rewrite"],
    panel: "quick",
  },
  {
    id: "script",
    label: "Write a script",
    hint: "From premise to structured draft",
    to: "/script-studio",
    keywords: ["script", "write", "draft", "video", "outline", "hook", "story"],
    panel: "quick",
  },
  {
    id: "image",
    label: "Create an image",
    hint: "Brand-consistent visuals",
    to: "/image-studio",
    keywords: ["image", "picture", "photo", "art", "visual", "generate", "draw"],
    panel: "quick",
  },
  {
    id: "thumbnail",
    label: "Make a thumbnail",
    hint: "A frame that earns the click",
    to: "/thumbnail-studio",
    keywords: ["thumbnail", "cover", "youtube", "frame"],
    panel: "quick",
  },
  {
    id: "upload",
    label: "Upload a file",
    hint: "Footage, briefs and references",
    to: "/files",
    keywords: ["upload", "file", "files", "asset", "assets", "import"],
    panel: "quick",
  },
  {
    id: "projects",
    label: "Open projects",
    hint: "Briefs, scripts and assets together",
    to: "/projects",
    keywords: ["project", "projects", "campaign", "series", "client", "recent", "workspace"],
    panel: "projects",
  },
  {
    id: "planner",
    label: "Plan content",
    hint: "Your content calendar",
    to: "/content-planner",
    keywords: ["plan", "planner", "calendar", "schedule", "publish", "week", "month", "content"],
    panel: "stats",
  },
  {
    id: "credits",
    label: "Check credits and usage",
    hint: "Balance and recent activity",
    to: "/billing",
    keywords: [
      "credit",
      "credits",
      "billing",
      "plan",
      "usage",
      "balance",
      "pay",
      "upgrade",
      "cost",
    ],
    panel: "activity",
  },
  {
    id: "memory",
    label: "Open AI Memory",
    hint: "What CreatorOS remembers",
    to: "/ai-memory",
    keywords: ["memory", "remember", "brain", "knowledge", "notes"],
  },
  {
    id: "settings",
    label: "Open settings",
    hint: "Profile, theme, preferences",
    to: "/settings",
    keywords: ["settings", "profile", "theme", "dark", "light", "account", "preferences"],
  },
];

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9 ]+/g, " ")
    .trim();

/** Best matches first. Empty query returns nothing (the bar shows its idle hints instead). */
export function rankTargets(query: string, limit = 5): Target[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const scored: { t: Target; score: number }[] = [];
  for (const t of TARGETS) {
    const label = norm(t.label);
    let score = 0;
    for (const w of words) {
      if (label.split(" ").some((x) => x.startsWith(w))) score += 3;
      else if (t.keywords.some((k) => k === w)) score += 3;
      else if (t.keywords.some((k) => k.startsWith(w))) score += 2;
      else if (w.length > 2 && label.includes(w)) score += 1;
    }
    if (score > 0) scored.push({ t, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.t);
}

/** Move one panel to the front, keeping the others in their original order. */
export function orderFor(panel: PanelId | undefined): PanelId[] {
  if (!panel) return [...DEFAULT_ORDER];
  return [panel, ...DEFAULT_ORDER.filter((p) => p !== panel)];
}
