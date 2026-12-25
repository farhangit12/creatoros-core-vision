/**
 * Server-side error reporting. Does nothing unless SENTRY_DSN is set, so local
 * dev and tests send nothing. Privacy: no user info, cookies, headers, request
 * bodies or query strings are collected (project rule: no PII in logs).
 * Errors only -- no tracing or replay.
 *
 * The Sentry server SDK is imported lazily and never in the browser: logger.ts
 * (which calls this) is also reachable from client code, and a static import
 * would pull the whole Node SDK into the browser bundle.
 */
let started = false;

type NodeSentry = typeof import("@sentry/node");

function start(Sentry: NodeSentry): boolean {
  if (started) return true;
  const dsn = process.env["SENTRY_DSN"];
  if (!dsn) return false;
  Sentry.init({
    dsn,
    environment: process.env["VERCEL_ENV"] ?? "development",
    release: process.env["VERCEL_GIT_COMMIT_SHA"],
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    // No trail of clicks, pages or log lines before the error: button labels can hold what someone wrote.
    maxBreadcrumbs: 0,
  });
  started = true;
  return true;
}

/** Sends one error. `requestId` is the only context attached. Never throws. */
export async function reportServerError(error: unknown, requestId?: string): Promise<void> {
  if (typeof window !== "undefined" || typeof process === "undefined" || !process.env["SENTRY_DSN"])
    return;
  try {
    const [Sentry, { executionContextStorage }] = await Promise.all([
      import("@sentry/node"),
      import("./execution-context"),
    ]);
    // Read before any further await so the per-request store is still in scope.
    const waitUntil = executionContextStorage.getStore();
    if (!start(Sentry)) return;
    Sentry.captureException(error, requestId ? { tags: { requestId } } : undefined);
    // Serverless: keep the function alive until the event is sent.
    const flush = Sentry.flush(2000);
    if (waitUntil) waitUntil(flush);
    else await flush;
  } catch {
    // Error reporting must never break the request.
  }
}
