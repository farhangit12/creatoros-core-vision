import { expect, it, vi } from "vitest";
import {
  getCookieConsent,
  onOpenCookieChoices,
  openCookieChoices,
  PREFERENCE_KEYS,
  setCookieConsent,
} from "./cookie-consent";

const kept = new Map<string, string>();
const page = Object.assign(new EventTarget(), {
  localStorage: {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  },
});
vi.stubGlobal("window", page);

it("saying no removes everything the optional choice had kept", () => {
  setCookieConsent("accepted");
  for (const key of Object.values(PREFERENCE_KEYS)) kept.set(key, "x");
  setCookieConsent("rejected");
  expect(getCookieConsent()).toBe("rejected");
  expect(kept.size).toBe(1); // Only the choice itself.
});

it("can be opened again, until nobody listens", () => {
  const show = vi.fn();
  const stop = onOpenCookieChoices(show);
  openCookieChoices();
  stop();
  openCookieChoices();
  expect(show).toHaveBeenCalledTimes(1);
});
