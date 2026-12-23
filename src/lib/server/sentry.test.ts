import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  flush: vi.fn(() => Promise.resolve(true)),
}));
vi.mock("@sentry/node", () => h);

beforeEach(() => {
  vi.resetModules();
  h.init.mockClear();
  h.captureException.mockClear();
  h.flush.mockClear();
  delete process.env["SENTRY_DSN"];
});

describe("reportServerError", () => {
  it("sends nothing when SENTRY_DSN is not set", async () => {
    const { reportServerError } = await import("./sentry");
    await reportServerError(new Error("x"), "req-1");
    expect(h.init).not.toHaveBeenCalled();
    expect(h.captureException).not.toHaveBeenCalled();
  });

  it("inits once with all user data collection off and tags only the request id", async () => {
    process.env["SENTRY_DSN"] = "https://key@o1.ingest.de.sentry.io/1";
    const { reportServerError } = await import("./sentry");
    const error = new Error("boom");
    await reportServerError(error, "req-1");
    await reportServerError(error, "req-2");
    expect(h.init).toHaveBeenCalledTimes(1);
    expect(h.init.mock.calls[0]![0]).toMatchObject({
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
      },
    });
    expect(h.captureException).toHaveBeenNthCalledWith(1, error, { tags: { requestId: "req-1" } });
    expect(h.flush).toHaveBeenCalled();
  });

  it("logger.error with an Error reports it; warn and error-without-Error do not", async () => {
    process.env["SENTRY_DSN"] = "https://key@o1.ingest.de.sentry.io/1";
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { logger } = await import("./logger");
    logger.warn("just a warning", { requestId: "r" });
    logger.error("no error object");
    expect(h.captureException).not.toHaveBeenCalled();
    const error = new Error("real failure");
    logger.error("it broke", { requestId: "r9", userId: "u1" }, error);
    await vi.waitFor(() =>
      expect(h.captureException).toHaveBeenCalledWith(error, { tags: { requestId: "r9" } }),
    );
  });
});
