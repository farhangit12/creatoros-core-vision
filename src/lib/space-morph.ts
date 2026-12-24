/**
 * Links a dashboard icon to the workspace it opens, so one visibly turns into
 * the other. The styles are under "Moving between spaces" in styles.css.
 */
const NAME = "workspace";
let cameFrom = "";

/** Call just before a page change, while the old page is still on screen. */
export function markSpace(from: string, to: string) {
  cameFrom = from;
  document.documentElement.toggleAttribute("data-going-home", to === "/dashboard");
  for (const tile of document.querySelectorAll<HTMLElement>("main [data-tile]")) {
    tile.style.viewTransitionName = tile.dataset["tile"] === to ? NAME : "";
  }
}

/** On the way back to the dashboard: the icon the workspace shrinks into. */
export const isReturningFrom = (path: string) => cameFrom === path;
