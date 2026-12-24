import type { Branch } from "@/lib/memory-tree";

/** Lays real notes and files out as a turning disc, and links notes that share uncommon words. */

export type Dot = {
  /** Id of the note or file; a part carries its file's id. */
  id: string;
  label: string;
  topic: number;
  kind: "memory" | "document" | "part";
  x: number;
  y: number;
  /** Height: the more links, the higher. */
  z: number;
  links: number;
};
export type Hub = { name: string; count: number; x: number; y: number; r: number };
export type MemoryMap = { dots: Dot[]; hubs: Hub[]; links: [number, number][] };
export type View = { yaw: number; tilt: number; zoom: number; x: number; y: number };

const COMMON = new Set(
  "about after again also always because been before being both could does doing don't down each even every from have into just know like make makes many more most much must need never only other over please really should some such than that their them then there these they thing things this those through very want wants were what when where which while with would your yours mine".split(
    " ",
  ),
);
const LINKS_PER_NOTE = 4;
const PARTS_PER_FILE = 40;
const MAX_PARTS = 1200;

const wordsOf = (text: string) =>
  new Set(
    (text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [])
      .filter((w) => !COMMON.has(w))
      .map((w) => (w.length > 4 ? w.replace(/s$/, "") : w)),
  );

/** Pairs of texts that share words. A rarer word counts for more; a word nearly everyone uses links nothing. */
export function linkTexts(texts: string[]): [number, number][] {
  const users = new Map<string, number[]>();
  texts.forEach((text, i) => {
    for (const word of wordsOf(text)) {
      const list = users.get(word);
      if (list) list.push(i);
      else users.set(word, [i]);
    }
  });
  const tooCommon = Math.min(60, Math.max(3, texts.length * 0.4));
  const scores = texts.map(() => new Map<number, number>());
  for (const list of users.values()) {
    if (list.length < 2 || list.length > tooCommon) continue;
    const weight = 1 / Math.log2(1 + list.length);
    for (const a of list)
      for (const b of list) if (a !== b) scores[a]!.set(b, (scores[a]!.get(b) ?? 0) + weight);
  }
  const seen = new Set<number>();
  const links: [number, number][] = [];
  scores.forEach((row, a) => {
    const best = [...row].sort((p, q) => q[1] - p[1] || p[0] - q[0]).slice(0, LINKS_PER_NOTE);
    for (const [b] of best) {
      const [low, high] = a < b ? [a, b] : [b, a];
      const key = low * texts.length + high;
      if (seen.has(key)) continue;
      seen.add(key);
      links.push([low, high]);
    }
  });
  return links;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

export function buildMap(branches: Branch[], partsOf: ReadonlyMap<string, number>): MemoryMap {
  const items = branches.flatMap((b, topic) => b.leaves.map((leaf) => ({ ...leaf, topic })));
  const pairs = linkTexts(items.map((i) => i.label));
  const degree = items.map(() => 0);
  for (const [a, b] of pairs) {
    degree[a]!++;
    degree[b]!++;
  }

  let partsLeft = MAX_PARTS;
  const groups = branches.map((_, topic) => {
    // The most linked notes sit in the middle, so each topic rises to a peak.
    const members = items
      .map((item, index) => ({ item, index }))
      .filter((m) => m.item.topic === topic)
      .sort((a, b) => degree[b.index]! - degree[a.index]!);
    const parts = members.flatMap(({ item }) => {
      if (item.kind !== "document") return [];
      const n = Math.min(partsOf.get(item.id) ?? 0, PARTS_PER_FILE, partsLeft);
      partsLeft -= n;
      return Array.from({ length: n }, () => item);
    });
    return { members, parts, size: Math.sqrt(members.length + parts.length + 2) };
  });

  // Each topic gets a share of the circle that fits its size, so topics never overlap.
  const total = groups.reduce((sum, g) => sum + g.size, 0);
  const ring = 0.64;
  const unit = Math.min(0.055, groups.length === 1 ? 0.3 / total : (Math.PI * ring * 0.86) / total);
  const place: number[] = [];
  const dots: Dot[] = [];
  let angle = 0;
  const hubs = groups.map(({ members, parts, size }, topic): Hub => {
    const share = (size / total) * Math.PI * 2;
    const middle = angle + share / 2;
    angle += share;
    const r = Math.min(size * unit, 0.34);
    const x = Math.cos(middle) * ring;
    const y = Math.sin(middle) * ring;
    const slots = members.length + parts.length;
    const at = (n: number) => {
      const far = Math.sqrt((n + 0.5) / slots) * r;
      return { x: x + Math.cos(n * GOLDEN) * far, y: y + Math.sin(n * GOLDEN) * far };
    };
    members.forEach(({ item, index }, n) => {
      place[index] = dots.length;
      dots.push({
        id: item.id,
        label: item.label,
        topic,
        kind: item.kind,
        ...at(n),
        z: 0.02 + Math.min(degree[index]!, 8) * 0.03,
        links: degree[index]!,
      });
    });
    parts.forEach((file, n) =>
      dots.push({
        id: file.id,
        label: file.label,
        topic,
        kind: "part",
        ...at(members.length + n),
        z: 0,
        links: 0,
      }),
    );
    return { name: branches[topic]!.name, count: members.length, x, y, r };
  });
  return { dots, hubs, links: pairs.map(([a, b]) => [place[a]!, place[b]!]) };
}

/** A point on the disc as seen from the current view, before scaling to pixels. */
export function project(x: number, y: number, z: number, view: View) {
  const cos = Math.cos(view.yaw);
  const sin = Math.sin(view.yaw);
  const dx = x - view.x;
  const dy = y - view.y;
  const across = dx * cos - dy * sin;
  const away = dx * sin + dy * cos;
  const near = 1 / (1 - away * Math.cos(view.tilt) * 0.28);
  return {
    x: across * near * view.zoom,
    y: (away * Math.sin(view.tilt) - z * Math.cos(view.tilt)) * near * view.zoom,
    near,
  };
}

/** The turn that brings a topic to the front, the short way round. */
export function turnTo(hub: { x: number; y: number }, yaw: number): number {
  const goal = Math.PI / 2 - Math.atan2(hub.y, hub.x);
  const delta = (goal - yaw) % (Math.PI * 2);
  return (
    yaw + (delta > Math.PI ? delta - Math.PI * 2 : delta < -Math.PI ? delta + Math.PI * 2 : delta)
  );
}
