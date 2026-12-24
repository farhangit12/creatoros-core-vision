import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server/ai/chat", () => ({ listConversations: vi.fn() }));
vi.mock("@/lib/server/ai/history", () => ({ listStudioCreations: vi.fn() }));

import { arrange, type LibraryItem, type LibraryKind } from "./library";

const now = new Date(2026, 11, 24, 15);
const item = (id: string, kind: LibraryKind, title: string, at: Date): LibraryItem => ({
  id,
  kind,
  title,
  at,
  pictures: [],
  output: null,
});
const items = [
  item("a", "chat", "Trip ideas", new Date(2026, 11, 24, 1)),
  item("b", "script", "Night trains", new Date(2026, 11, 23, 23)),
  item("c", "image", "Desk", new Date(2026, 11, 19)),
  item("d", "script", "Budget trip", new Date(2026, 9, 2)),
];
const ids = (
  kind: LibraryKind | "all",
  query = "",
  sort: "newest" | "oldest" | "name" = "newest",
) => arrange(items, { kind, query, sort }, now).map((g) => g.items.map((i) => i.id));

describe("arrange", () => {
  it("puts work under the day it was made", () => {
    const names = arrange(items, { kind: "all", query: "", sort: "newest" }, now).map(
      (g) => g.name,
    );
    expect(names.slice(0, 3)).toEqual(["Today", "Yesterday", "Earlier this week"]);
    expect(names[3]).toMatch(/2026/);
    expect(ids("all")).toEqual([["a"], ["b"], ["c"], ["d"]]);
  });
  it("filters by kind and by words in the title", () => {
    expect(ids("script")).toEqual([["b"], ["d"]]);
    expect(ids("all", " TRIP ")).toEqual([["a"], ["d"]]);
    expect(ids("image", "trip")).toEqual([]);
  });
  it("sorts the other way and by name", () => {
    expect(ids("all", "", "oldest").flat()).toEqual(["d", "c", "b", "a"]);
    expect(ids("all", "", "name")).toEqual([["d", "c", "b", "a"]]);
  });
});
