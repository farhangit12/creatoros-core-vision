import { beforeEach, describe, expect, it, vi } from "vitest";

const store = () => {
  const kept = new Map<string, string>();
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};
let light = false;
const CONSENT = "creatoros-cookie-consent";

beforeEach(() => {
  light = false;
  vi.resetModules();
  vi.stubGlobal("window", {
    sessionStorage: store(),
    localStorage: store(),
    matchMedia: () => ({ matches: false }),
  });
  vi.stubGlobal("localStorage", window.localStorage);
  vi.stubGlobal("document", {
    documentElement: { classList: { toggle: (_name: string, on: boolean) => (light = on) } },
  });
});

describe("theme", () => {
  it("does nothing before anyone chose", async () => {
    const theme = await import("./theme");
    theme.paintTheme();
    expect(theme.themeNow()).toBeNull();
  });

  it.each([
    ["/", null, "system"],
    ["/dashboard", "light", "light"],
    ["/dashboard", null, "dark"],
  ])("starts %s with the account's theme (%s) as %s, and keeps it for the tab", async (...args) => {
    const [pathname, saved, shown] = args;
    const html = { getAttribute: () => saved, setAttribute() {}, classList: { add() {} } };
    const link = { setAttribute() {} };
    const { THEME_INIT_SCRIPT, themeNow } = await import("./theme");
    vi.stubGlobal("sessionStorage", window.sessionStorage);
    vi.stubGlobal("location", { pathname });
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("document", {
      documentElement: html,
      createElement: () => link,
      head: { appendChild() {} },
    });
    new Function(THEME_INIT_SCRIPT)();
    expect(themeNow()).toBe(shown);
  });

  it("keeps the choice for the tab without consent, and comes back after a rebuild", async () => {
    const theme = await import("./theme");
    theme.applyTheme("light");
    expect(window.localStorage.getItem(theme.THEME_STORAGE_KEY)).toBeNull();
    light = false; // the class got lost
    theme.paintTheme();
    expect(light).toBe(true);
    vi.resetModules(); // a full page load
    expect((await import("./theme")).themeNow()).toBe("light");
  });

  it("keeps it for later visits only with consent", async () => {
    window.localStorage.setItem(CONSENT, "accepted");
    const theme = await import("./theme");
    theme.applyTheme("light");
    expect(window.localStorage.getItem(theme.THEME_STORAGE_KEY)).toBe("light");
  });
});
