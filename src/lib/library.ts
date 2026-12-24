import { allPages } from "@/lib/all-pages";
import { listConversations } from "@/lib/server/ai/chat";
import { listStudioCreations } from "@/lib/server/ai/history";
import { CREATIONS_PAGE } from "@/lib/server/list-limit";

export type LibraryKind = "chat" | "script" | "image" | "thumbnail";

export type LibraryItem = {
  id: string;
  kind: LibraryKind;
  title: string;
  /** Where it was made for, such as YouTube. Only scripts have one. */
  platform?: string;
  at: Date;
  pictures: { id: string; url: string }[];
  output: unknown;
};

/** The studio and the actions behind each kind of saved work. */
export const STUDIO_OF = {
  script: { feature: "script-studio", operations: ["script.generate"] },
  image: { feature: "image-studio", operations: ["image.generate", "image.variation"] },
  thumbnail: { feature: "thumbnail-studio", operations: ["thumbnail.generate"] },
} as const;
export type StudioKind = keyof typeof STUDIO_OF;

async function creations(kind: StudioKind): Promise<LibraryItem[]> {
  const { feature, operations } = STUDIO_OF[kind];
  const rows = await allPages(
    (offset) => listStudioCreations({ data: { feature, operations: [...operations], offset } }),
    CREATIONS_PAGE,
  );
  return rows.map((row) => {
    const input = (row.input ?? {}) as { topic?: string; prompt?: string; platform?: string };
    return {
      id: row.id,
      kind,
      title: input.topic || input.prompt || `Untitled ${kind}`,
      ...(input.platform ? { platform: input.platform } : {}),
      at: new Date(row.createdAt),
      pictures: row.assets.map(({ id, url }) => ({ id, url })),
      output: row.output,
    };
  });
}

/** Everything a person made, one flat list, newest first. */
export async function loadLibrary(): Promise<LibraryItem[]> {
  const [chats, ...made] = await Promise.all([
    allPages((offset) => listConversations({ data: { offset } })),
    creations("script"),
    creations("image"),
    creations("thumbnail"),
  ]);
  const talks = chats.map((c): LibraryItem => ({
    id: c.id,
    kind: "chat",
    title: c.title || "Untitled chat",
    at: new Date(c.updatedAt),
    pictures: [],
    output: null,
  }));
  return [...talks, ...made.flat()].sort((a, b) => b.at.getTime() - a.at.getTime());
}

export type LibrarySort = "newest" | "oldest" | "name";
export type LibraryGroup = { name: string; items: LibraryItem[] };

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const DAY = 24 * 60 * 60 * 1000;

function dateGroup(at: Date, now: Date): string {
  const age = Math.round((startOfDay(now) - startOfDay(at)) / DAY);
  if (age <= 0) return "Today";
  if (age === 1) return "Yesterday";
  if (age < 7) return "Earlier this week";
  return at.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

/** Filters, sorts and splits the list under date headings; by name it is one plain list. */
export function arrange(
  items: LibraryItem[],
  { kind, query, sort }: { kind: LibraryKind | "all"; query: string; sort: LibrarySort },
  now = new Date(),
): LibraryGroup[] {
  const q = query.trim().toLowerCase();
  const shown = items.filter(
    (i) => (kind === "all" || i.kind === kind) && (!q || i.title.toLowerCase().includes(q)),
  );
  if (sort === "name") {
    shown.sort((a, b) => a.title.localeCompare(b.title));
    return shown.length ? [{ name: "", items: shown }] : [];
  }
  shown.sort((a, b) => (b.at.getTime() - a.at.getTime()) * (sort === "newest" ? 1 : -1));
  const groups = new Map<string, LibraryItem[]>();
  for (const item of shown) {
    const name = dateGroup(item.at, now);
    const list = groups.get(name);
    if (list) list.push(item);
    else groups.set(name, [item]);
  }
  return [...groups].map(([name, list]) => ({ name, items: list }));
}
