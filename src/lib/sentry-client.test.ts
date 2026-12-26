import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("sends the error itself, and no cancelled fades, clicks, visits, cookies or question marks in addresses", async () => {
  vi.stubEnv("VITE_SENTRY_DSN", "https://key@o1.ingest.de.sentry.io/1");
  const sent: string[] = [];
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    sent.push(
      typeof init.body === "string" ? init.body : new TextDecoder().decode(init.body as never),
    );
    return new Response("{}");
  });
  const { initSentryClient, reportClientError } = await import("./sentry-client");
  const { addBreadcrumb, getClient } = await import("@sentry/browser");
  vi.stubGlobal("window", {});
  initSentryClient();
  addBreadcrumb({ message: "clicked: my private title" });
  reportClientError(
    new DOMException("Transition was skipped. New ViewTransition started", "AbortError"),
  );
  reportClientError(new Error("the page broke"));
  await getClient()!.flush(2000);
  // The other message is Sentry's own count of what was left out.
  const reports = sent.filter((body) => body.includes('{"type":"event"}'));
  expect(reports).toHaveLength(1);
  expect(reports[0]).toContain("the page broke");
  expect(sent.join()).not.toMatch(
    /private title|Transition was|"type":"session"|cookie|ip_address/i,
  );
});
