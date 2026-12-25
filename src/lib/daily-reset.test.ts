import { expect, it } from "vitest";
import { nextReset, untilReset } from "./daily-reset";

it("resets at the next midnight UTC, also at the end of a year", () => {
  expect(nextReset(new Date("2026-12-31T23:00:00Z")).toISOString()).toBe(
    "2027-01-01T00:00:00.000Z",
  );
});

it("says how long is left without naming a time zone", () => {
  expect(untilReset(new Date("2026-05-01T18:40:00Z"))).toBe("in about 5 hours");
  expect(untilReset(new Date("2026-05-01T23:00:00Z"))).toBe("in about 1 hour");
  expect(untilReset(new Date("2026-05-01T23:45:00Z"))).toBe("in less than an hour");
});
