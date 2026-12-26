import {
  BrowserClient,
  captureException,
  dedupeIntegration,
  defaultStackParser,
  eventFiltersIntegration,
  getCurrentScope,
  globalHandlersIntegration,
  httpContextIntegration,
  linkedErrorsIntegration,
  makeFetchTransport,
} from "@sentry/browser";

/**
 * Browser error reporting. Does nothing unless VITE_SENTRY_DSN was set at build
 * time. Built from its parts instead of `Sentry.init`, which keeps it small (every page loads this)
 * and leaves out what we never want: Session Replay (it would record chats), tracing, reports of every
 * visit, and the trail of clicks before an error (button labels can hold what someone wrote).
 */
let started = false;

export function initSentryClient(): void {
  const dsn = import.meta.env["VITE_SENTRY_DSN"] as string | undefined;
  if (started || !dsn || typeof window === "undefined") return;
  started = true;
  const client = new BrowserClient({
    dsn,
    environment: import.meta.env.MODE,
    transport: makeFetchTransport,
    stackParser: defaultStackParser,
    integrations: [
      // Two quick clicks cancel the first page's fade. The browser calls that an error; nothing is wrong.
      eventFiltersIntegration({ ignoreErrors: [/Transition was (skipped|aborted)/] }),
      globalHandlersIntegration(),
      linkedErrorsIntegration(),
      dedupeIntegration(),
      httpContextIntegration(),
    ],
    maxBreadcrumbs: 0,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
  });
  getCurrentScope().setClient(client);
  client.init();
}

export function reportClientError(error: unknown): void {
  if (started) captureException(error);
}
