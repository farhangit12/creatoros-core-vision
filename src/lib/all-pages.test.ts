import { expect, it, vi } from "vitest";
import { allPages } from "./all-pages";

const items = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i) }));

it("reads every page once and stops at the first short one", async () => {
  const all = items(5);
  const load = vi.fn(async (offset: number) => all.slice(offset, offset + 2));
  expect(await allPages(load, 2)).toEqual(all);
  expect(load.mock.calls).toEqual([[0], [2], [4]]);
});

it("keeps an item once when a new one pushes it to the next page", async () => {
  const pages = [items(2), [{ id: "1" }]];
  expect(await allPages(async (offset) => pages[offset / 2] ?? [], 2)).toEqual(items(2));
});
