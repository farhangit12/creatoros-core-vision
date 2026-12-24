/** Rows in one page of a list. The browser asks for the next page until it has them all (lib/all-pages.ts),
 * so one huge account can't overload the database with a single request. */
export const MAX_LIST_ROWS = 1000;

/** Creations carry whole scripts, so their pages are smaller. */
export const CREATIONS_PAGE = 200;
