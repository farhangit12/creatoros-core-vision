import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "@/db";
import { auditLog } from "@/db/schema";

const h = vi.hoisted(() => ({ send: vi.fn(), credits: vi.fn() }));
vi.mock("@/lib/server/email", () => ({ sendLimitWarningEmail: h.send }));
vi.mock("@/lib/server/files-storage", () => ({ getStorageCredits: h.credits }));

/** Fresh module = empty 10-minute cache. */
async function load() {
  vi.resetModules();
  return import("./free-limits");
}

beforeEach(async () => {
  h.send.mockReset().mockResolvedValue(undefined);
  h.credits.mockReset().mockResolvedValue(0.1);
  await db.delete(auditLog).where(eq(auditLog.event, "free_limit_warning"));
});
afterEach(() => vi.useRealTimers());

it("emails the owner once at 80% and once at 95%, even when many requests notice at once", async () => {
  const { warnOwnerNearLimit } = await load();
  await warnOwnerNearLimit("Test", 0.79, "day");
  expect(h.send).not.toHaveBeenCalled();
  await Promise.all(Array.from({ length: 5 }, () => warnOwnerNearLimit("Test", 0.85, "day")));
  expect(h.send).toHaveBeenCalledTimes(1);
  await warnOwnerNearLimit("Test", 1.2, "day");
  await warnOwnerNearLimit("Test", 1.3, "day");
  expect(h.send).toHaveBeenCalledTimes(2);
  expect(h.send).toHaveBeenLastCalledWith({ service: "Test", percent: 100, period: "day" });
});

it("never throws when the email cannot be sent", async () => {
  const { warnOwnerNearLimit } = await load();
  h.send.mockRejectedValue(new Error("down"));
  await expect(warnOwnerNearLimit("Test", 0.9, "month")).resolves.toBeUndefined();
});

it("pauses uploads when file storage is full, and asks Cloudinary only once", async () => {
  h.credits.mockResolvedValue(0.96);
  const { assertStorageSpace } = await load();
  await expect(assertStorageSpace("files")).rejects.toThrow("File storage is full");
  await expect(assertStorageSpace("files")).rejects.toThrow("File storage is full");
  await expect(assertStorageSpace("database")).resolves.toBeUndefined(); // the test database is tiny
  expect(h.credits).toHaveBeenCalledTimes(1);
  await vi.waitFor(() =>
    expect(h.send).toHaveBeenCalledWith(
      expect.objectContaining({ service: "Cloudinary file storage" }),
    ),
  );
});

it("lets uploads through when the check itself fails", async () => {
  h.credits.mockRejectedValue(new Error("Cloudinary usage check failed (500)."));
  const { assertStorageSpace } = await load();
  await expect(assertStorageSpace("files")).resolves.toBeUndefined();
});

it("reads the daily allowance from response headers and from a daily-limit error", async () => {
  const { warnIfProviderNearLimit } = await load();
  const response = (remaining: string, status = 200) =>
    new Response(null, {
      status,
      headers: {
        "x-ratelimit-limit-requests": "1000",
        "x-ratelimit-remaining-requests": remaining,
      },
    });
  warnIfProviderNearLimit("Fine", response("900"), "");
  warnIfProviderNearLimit("No headers", new Response(null), "");
  warnIfProviderNearLimit("Busy minute", response("900", 429), "Limit on tokens per minute (TPM)");
  warnIfProviderNearLimit("Near", response("150"), "");
  warnIfProviderNearLimit("Hit", response("900", 429), "Limit reached on tokens per day (TPD)");
  await vi.waitFor(() => expect(h.send).toHaveBeenCalledTimes(2));
  expect(h.send.mock.calls.map(([params]) => params.service).sort()).toEqual(["Hit", "Near"]);
});
