export const HOME_PATH = "/dashboard";

/** Where to go after signing in. The value comes from the address bar, so only a page of this app is accepted. */
export function returnPath(next: unknown): string {
  if (typeof next !== "string" || next.length > 500 || !/^\/[^/\\]/.test(next)) return HOME_PATH;
  const base = "https://app.invalid";
  const url = URL.canParse(next, base) ? new URL(next, base) : null;
  if (url?.origin !== base || /^\/(login|signup|api)(\/|$)/.test(url.pathname)) return HOME_PATH;
  return url.pathname + url.search;
}
