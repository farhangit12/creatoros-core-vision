import { TURNSTILE_SITE_KEY } from "@/lib/captcha";

const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

/** Only our own script files and the inline scripts that carry this response's nonce may run, so a script
 * someone manages to put into a page does nothing. A cached public page keeps its nonce together with its
 * HTML; those pages show no user content. Vite's dev server adds its own inline scripts, hence the exception. */
const csp = (nonce: string) =>
  [
    "default-src 'self'",
    `script-src 'self' ${import.meta.env.DEV ? "'unsafe-inline'" : `'nonce-${nonce}'`}${TURNSTILE_SITE_KEY ? ` ${TURNSTILE_ORIGIN}` : ""}`,
    ...(TURNSTILE_SITE_KEY ? [`frame-src ${TURNSTILE_ORIGIN}`] : []),
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    // The second address is where Google keeps the profile picture of people who sign in with it.
    "img-src 'self' data: https://res.cloudinary.com https://lh3.googleusercontent.com",
    // Uploads (files, avatar, image/thumbnail reference images) go straight
    // from the browser to Cloudinary's upload API via signed XHR/fetch (see
    // src/lib/files-upload-client.ts) -- connect-src must allow it or every
    // direct upload silently fails with a CSP-blocked fetch error.
    "connect-src 'self' https://api.cloudinary.com https://*.ingest.de.sentry.io",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join("; ");

/**
 * Applied to every response (SSR pages and API routes alike) from
 * src/server.ts's fetch handler -- one enforcement point for the whole app.
 * `style-src` also needs 'unsafe-inline' because Tailwind/Radix/many UI
 * primitives in this app set inline `style` attributes at runtime.
 */
export async function applySecurityHeaders(response: Response, nonce: string): Promise<Response> {
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", csp(nonce));
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  // allow-popups variant: Google sign-in may open a popup/redirect; a strict
  // same-origin COOP could sever it.
  headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
