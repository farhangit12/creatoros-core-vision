/** Groups memories by the words in them for the tree. No AI, no stored labels. */

/** On a tie the earlier topic wins. */
const TOPICS: { name: string; words: RegExp }[] = [
  {
    name: "Voice",
    words:
      /\b(voice|tone|funny|humou?r|casual|formal|friendly|slang|emojis?|sarcas\w*|phras\w+)\b/gi,
  },
  {
    name: "Goals",
    words: /\b(goals?|grow\w*|reach|earn|monetis\w+|monetiz\w+|launch\w*|target|sponsors?)\b/gi,
  },
  {
    name: "Audience",
    words: /\b(audience|viewers?|followers?|subscribers?|readers?|beginners?|customers?|fans?)\b/gi,
  },
  {
    name: "Content",
    words:
      /\b(channel|videos?|niche|series|scripts?|thumbnails?|podcasts?|posts?|reels?|shorts?|hooks?|episodes?)\b/gi,
  },
  {
    name: "Preferences",
    words: /\b(prefer\w*|like|love|hate|avoid|never|always|don'?t|favou?rite)\b/gi,
  },
];

export function topicOf(content: string): string {
  let best = "Other";
  let most = 0;
  for (const { name, words } of TOPICS) {
    const count = content.match(words)?.length ?? 0;
    if (count > most) {
      best = name;
      most = count;
    }
  }
  return best;
}

export type Leaf = { id: string; label: string; kind: "memory" | "document" };
export type Branch = { name: string; leaves: Leaf[] };

/** Branches in a fixed order; a topic with nothing in it does not appear. */
export function growBranches(
  memories: { id: string; content: string }[],
  documents: { id: string; name: string }[],
): Branch[] {
  const byTopic = new Map<string, Leaf[]>();
  for (const m of memories) {
    const topic = topicOf(m.content);
    const leaves = byTopic.get(topic) ?? [];
    leaves.push({ id: m.id, label: m.content, kind: "memory" });
    byTopic.set(topic, leaves);
  }
  if (documents.length > 0) {
    byTopic.set(
      "Documents",
      documents.map((d) => ({ id: d.id, label: d.name, kind: "document" })),
    );
  }
  return [...TOPICS.map((t) => t.name), "Other", "Documents"].flatMap((name) => {
    const leaves = byTopic.get(name);
    return leaves ? [{ name, leaves }] : [];
  });
}

/** Leaves drawn per branch; the label always shows the full count. */
export const MAX_LEAVES = 6;
