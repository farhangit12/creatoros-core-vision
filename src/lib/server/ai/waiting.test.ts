import { describe, expect, it, vi } from "vitest";
import { UserError } from "@/lib/errors";
import { finishStudioRequest } from "@/lib/studio-request";
import { withWaitingSignal } from "./waiting";

vi.mock("@/lib/server/logger", () => ({ logger: { error: vi.fn() } }));

const run = (work: Parameters<typeof withWaitingSignal<string>>[0], setWaiting = vi.fn()) => ({
  setWaiting,
  done: finishStudioRequest(Promise.resolve(withWaitingSignal(work)), setWaiting),
});

describe("the waiting signal of the studios", () => {
  it("says so only when the AI is really busy", async () => {
    const calm = run(async () => "script");
    await expect(calm.done).resolves.toBe("script");
    expect(calm.setWaiting.mock.calls).toEqual([[false]]);

    const busy = run(async (onBusy) => (onBusy(), "script"));
    await expect(busy.done).resolves.toBe("script");
    expect(busy.setWaiting.mock.calls).toEqual([[false], [true]]);
  });

  it("shows our own messages and hides every other error", async () => {
    await expect(run(() => Promise.reject(new UserError("Out of credits"))).done).rejects.toThrow(
      "Out of credits",
    );
    const internal = run(() => Promise.reject(new Error("password=hunter2")));
    await expect(internal.done).rejects.not.toThrow("hunter2");
  });
});
