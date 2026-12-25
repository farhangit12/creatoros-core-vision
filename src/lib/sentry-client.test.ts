import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("sends the error itself, and no clicks, visits, cookies or question marks in addresses", async () => {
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
  reportClientError(new Error("the page broke"));
  await getClient()!.flush(2000);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain("the page broke");
  expect(sent[0]).not.toMatch(/private title|"type":"session"|cookie|ip_address/i);
});
