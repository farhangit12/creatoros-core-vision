import * as Sentry from "@sentry/react";

/**
 * Browser error reporting. Does nothing unless VITE_SENTRY_DSN was set at build
 * time. Errors only: no Session Replay (it would record chat contents), no
 * tracing, no user info or request data.
 */
let started = false;

export function initSentryClient(): void {
  const dsn = import.meta.env["VITE_SENTRY_DSN"] as string | undefined;
  if (started || !dsn || typeof window === "undefined") return;
  started = true;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
  });
}

export function reportClientError(error: unknown): void {
  if (started) Sentry.captureException(error);
}
