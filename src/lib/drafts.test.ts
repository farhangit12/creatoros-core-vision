import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { clearDrafts, readDraft, writeDraft } from "./drafts";

beforeEach(() => {
  // Object.keys works on this like it does on the browser's own localStorage.
  const store = Object.create({
    getItem(key: string) {
      return (this as Record<string, string>)[key] ?? null;
    },
    setItem(key: string, value: string) {
      (this as Record<string, string>)[key] = value;
    },
    removeItem(key: string) {
      delete (this as Record<string, string>)[key];
    },
  });
  vi.stubGlobal("localStorage", store);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("gives a draft back only to the person who wrote it", () => {
  writeDraft("a", "chat", "my idea");
  expect(readDraft("a", "chat")).toBe("my idea");
  expect(readDraft("b", "chat")).toBeNull();
});

it("forgets drafts on request, after a week and on sign-out, and nothing else", () => {
  vi.useFakeTimers();
  localStorage.setItem("creatoros-theme", "dark");
  writeDraft("a", "chat", "one");
  writeDraft("a", "chat", null);
  expect(readDraft("a", "chat")).toBeNull();
  writeDraft("a", "chat", "two");
  vi.advanceTimersByTime(8 * 24 * 60 * 60_000);
  expect(readDraft("a", "chat")).toBeNull();
  writeDraft("a", "chat", "three");
  clearDrafts();
  expect(Object.keys(localStorage)).toEqual(["creatoros-theme"]);
});

it("keeps working when storage is blocked or holds something else", () => {
  localStorage.setItem("creatoros-draft:a:chat", "not json");
  expect(readDraft("a", "chat")).toBeNull();
  vi.stubGlobal("localStorage", undefined);
  expect(() => writeDraft("a", "chat", "x")).not.toThrow();
  expect(readDraft("a", "chat")).toBeNull();
});
