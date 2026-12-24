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
    expect(linkTexts(notes).length).toBeLessThanOrEqual(2000);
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
  it("links the right dots and lifts them", () => {
    expect(map.links.map((l) => l.map((i) => map.dots[i]!.id).sort())).toEqual([["1", "2"]]);
    const height = (id: string) => map.dots.find((d) => d.id === id)!.z;
    expect(height("1")).toBeGreaterThan(height("3"));
  });
  it("keeps topics apart and inside the disc", () => {
    for (const [i, a] of map.hubs.entries()) {
      expect(Math.hypot(a.x, a.y) + a.r).toBeLessThan(1);
      for (const b of map.hubs.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r);
    }
  });
});

it("turnTo brings a topic to the front, less than half a turn away", () => {
  const hub = { x: -0.6, y: -0.2 };
  const yaw = turnTo(hub, 7);
  expect(Math.abs(yaw - 7)).toBeLessThanOrEqual(Math.PI);
  const p = project(hub.x, hub.y, 0, { yaw, tilt: 0.8, zoom: 1, x: 0, y: 0 });
  expect(p.x).toBeCloseTo(0);
  expect(p.y).toBeGreaterThan(0);
});
