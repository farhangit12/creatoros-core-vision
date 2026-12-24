import { MAX_LIST_ROWS } from "@/lib/server/list-limit";

const MAX_PAGES = 50;

/** Reads a whole list page by page, so nothing is hidden once a list is longer than one page. An item that
 * moved to the next page while reading is kept once.
 * shortcut: stops after 50 pages; search on the server if anyone gets near that. */
export async function allPages<T extends { id: string }>(
  loadPage: (offset: number) => Promise<T[]>,
  pageSize = MAX_LIST_ROWS,
): Promise<T[]> {
  const rows = new Map<string, T>();
  for (let page = 0; page < MAX_PAGES; page++) {
    const items = await loadPage(page * pageSize);
    for (const item of items) rows.set(item.id, item);
    if (items.length < pageSize) break;
  }
  return [...rows.values()];
}
