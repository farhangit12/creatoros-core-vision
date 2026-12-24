import { useMatches } from "@tanstack/react-router";

/**
 * The page on screen. The router's `location` already names the next page while
 * it loads; using that would change the frame before the content.
 */
export function useShownPath(): string {
  return useMatches({ select: (matches) => matches.at(-1)?.pathname ?? "/" }).replace(
    /(.)\/$/,
    "$1",
  );
}
