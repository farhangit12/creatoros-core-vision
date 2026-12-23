/**
 * Cloudflare Turnstile site key (public). Baked in at build time, so the server and the browser always
 * agree on whether the check is on. Empty = no check.
 */
export const TURNSTILE_SITE_KEY = import.meta.env["VITE_TURNSTILE_SITE_KEY"] as string | undefined;
