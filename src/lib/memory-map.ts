import type { Branch } from "@/lib/memory-tree";

/** Lays real notes and files out as a web in space, and links notes that share uncommon words. */

export type Dot = {
  /** Id of the note or file; a part carries its file's id. */
  id: string;
  label: string;
  topic: number;
  kind: "memory" | "document" | "part";
  x: number;
  y: number;
  z: number;
  links: number;
};
export type Hub = { name: string; count: number; x: number; y: number; z: number };
export type MemoryMap = { dots: Dot[]; hubs: Hub[]; links: [number, number][] };
export type View = { yaw: number; tilt: number; zoom: number; x: number; y: number; z: number };

const COMMON = new Set(
  "about after again also always because been before being both could does doing don't down each even every from have into just know like make makes many more most much must need never only other over please really should some such than that their them then there these they thing things this those through very want wants were what when where which while with would your yours mine".split(
    " ",
  ),
);
const LINKS_PER_NOTE = 6;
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
/** The web is a ball, a little flatter than it is wide. */
const FLAT = 0.62;

/** Repeatable random numbers from a text, so a note keeps its place between visits. */
function randomFrom(text: string) {
  let seed = 2166136261;
  for (let i = 0; i < text.length; i++) seed = Math.imul(seed ^ text.charCodeAt(i), 16777619);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Point = { x: number; y: number; z: number };

function scatter(around: Point, near: number, far: number, random: () => number): Point {
  const up = random() * 2 - 1;
  const turn = random() * Math.PI * 2;
  const flat = Math.sqrt(1 - up * up);
  const out = near + (far - near) * random();
  const p = {
    x: around.x + Math.cos(turn) * flat * out,
    y: around.y + Math.sin(turn) * flat * out,
    z: around.z + up * out * FLAT,
  };
  const size = Math.hypot(p.x, p.y, p.z / FLAT);
  return size > 1 ? { x: p.x / size, y: p.y / size, z: p.z / size } : p;
}

export function buildMap(branches: Branch[], partsOf: ReadonlyMap<string, number>): MemoryMap {
  const items = branches.flatMap((b, topic) => b.leaves.map((leaf) => ({ ...leaf, topic })));
  const links = linkTexts(items.map((i) => i.label));
  const degree = items.map(() => 0);
  for (const [a, b] of links) {
    degree[a]!++;
    degree[b]!++;
  }

  const hubs = branches.map((branch, i): Hub => {
    const turn = i * GOLDEN;
    return {
      name: branch.name,
      count: branch.leaves.length,
      x: Math.cos(turn) * 0.58,
      y: Math.sin(turn) * 0.58,
      z: (1 - (2 * (i + 0.5)) / branches.length) * 0.44,
    };
  });

  // A dot has the same index as its item, so links need no translation.
  const dots: Dot[] = [];
  const taken: Point[] = [...hubs];
  items.forEach((item, i) => {
    const random = randomFrom(item.id);
    let best: Point | undefined;
    let most = -1;
    // Of a few places, the emptiest: spread out, but not in rows.
    for (let n = 0; n < 6; n++) {
      const p = scatter(hubs[item.topic]!, 0.16, 0.62, random);
      let room = Infinity;
      for (const t of taken) room = Math.min(room, Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z));
      if (room > most) {
        most = room;
        best = p;
      }
    }
    taken.push(best!);
    dots.push({ ...item, ...best!, links: degree[i]! });
  });

  let partsLeft = MAX_PARTS;
  items.forEach((item, i) => {
    if (item.kind !== "document") return;
    const count = Math.min(partsOf.get(item.id) ?? 0, PARTS_PER_FILE, partsLeft);
    partsLeft -= count;
    const random = randomFrom(`${item.id} parts`);
    for (let n = 0; n < count; n++)
      dots.push({ ...item, ...scatter(dots[i]!, 0.06, 0.34, random), kind: "part", links: 0 });
  });
  return { dots, hubs, links };
}

/** A point of the web as seen from the current view, before scaling to pixels. */
export function project(x: number, y: number, z: number, view: View) {
  const cos = Math.cos(view.yaw);
  const sin = Math.sin(view.yaw);
  const dx = x - view.x;
  const dy = y - view.y;
  const dz = z - view.z;
  const across = dx * cos - dy * sin;
  const away = dx * sin + dy * cos;
  const near = 1 / (1 - (away * Math.cos(view.tilt) + dz * Math.sin(view.tilt)) * 0.36);
  return {
    x: across * near * view.zoom,
    y: (away * Math.sin(view.tilt) - dz * Math.cos(view.tilt)) * near * view.zoom,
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
