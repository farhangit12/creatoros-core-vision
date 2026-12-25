import { expect, it, vi } from "vitest";

const init = vi.hoisted(() => vi.fn());
vi.mock("@sentry/react", () => ({ init, captureException: vi.fn() }));

it("reports errors only: no trail of clicks, no visit reports, no recording, no user data", async () => {
  vi.stubEnv("VITE_SENTRY_DSN", "https://key@o1.ingest.de.sentry.io/1");
  vi.stubGlobal("window", {});
  const { initSentryClient } = await import("./sentry-client");
  initSentryClient();
  const options = init.mock.calls[0]![0];
  expect(options.maxBreadcrumbs).toBe(0);
  expect(options.dataCollection).toMatchObject({ userInfo: false, cookies: false, httpBodies: [] });
  expect(Object.keys(options).filter((key) => /replay|trace/i.test(key))).toEqual([]);
  const kept = options.integrations([{ name: "BrowserSession" }, { name: "GlobalHandlers" }]);
  expect(kept).toEqual([{ name: "GlobalHandlers" }]);
});
