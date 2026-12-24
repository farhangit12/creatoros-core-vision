import { describe, expect, it } from "vitest";
import { buildMap, linkTexts, project, turnTo } from "./memory-map";
import { growBranches } from "./memory-tree";

describe("linkTexts", () => {
  it("links notes that share an uncommon word, once", () =>
    expect(linkTexts(["Budget cameras", "I review budget phones", "Born in Pune"])).toEqual([
      [0, 1],
    ]));
  it("ignores small common words", () =>
    expect(linkTexts(["I always want more", "They always want this"])).toEqual([]));
  it("stays small with the most notes allowed", () => {
    const notes = Array.from({ length: 500 }, (_, i) => `note${i % 40} topic${i % 9} video`);
    expect(linkTexts(notes).length).toBeLessThanOrEqual(3000);
  });
});

describe("buildMap", () => {
  const branches = growBranches(
    [
      { id: "1", content: "Casual tone for camera videos" },
      { id: "2", content: "My viewers love camera tips" },
      { id: "3", content: "Born in Pune" },
    ],
    [{ id: "d", name: "guide.pdf" }],
  );
  const map = buildMap(branches, new Map([["d", 3]]));

  it("draws every note and file once, plus the file's real parts", () => {
    expect(
      map.dots
        .filter((d) => d.kind !== "part")
        .map((d) => d.id)
        .sort(),
    ).toEqual(["1", "2", "3", "d"]);
    expect(map.dots.filter((d) => d.kind === "part").map((d) => d.id)).toEqual(["d", "d", "d"]);
  });
  it("links the right dots and counts their links", () => {
    expect(map.links.map((l) => l.map((i) => map.dots[i]!.id).sort())).toEqual([["1", "2"]]);
    expect(
      map.dots
        .slice(0, 4)
        .map((d) => [d.id, d.links])
        .sort(),
    ).toEqual([
      ["1", 1],
      ["2", 1],
      ["3", 0],
      ["d", 0],
    ]);
  });
  it("keeps topics apart and everything inside the web", () => {
    for (const [i, a] of map.hubs.entries())
      for (const b of map.hubs.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(0.3);
    for (const d of map.dots) expect(Math.hypot(d.x, d.y, d.z)).toBeLessThanOrEqual(1.001);
  });
  it("gives a note the same place on every visit", () =>
    expect(buildMap(branches, new Map([["d", 3]]))).toEqual(map));
});

it("turnTo brings a topic to the front, less than half a turn away", () => {
  const hub = { x: -0.6, y: -0.2 };
  const yaw = turnTo(hub, 7);
  expect(Math.abs(yaw - 7)).toBeLessThanOrEqual(Math.PI);
  const p = project(hub.x, hub.y, 0, { yaw, tilt: 0.8, zoom: 1, x: 0, y: 0, z: 0 });
  expect(p.x).toBeCloseTo(0);
  expect(p.y).toBeGreaterThan(0);
});
