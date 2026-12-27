import { hasPreferencesConsent, PREFERENCE_KEYS } from "@/lib/cookie-consent";

export type ThemeSetting = "dark" | "light" | "system";

export const THEME_STORAGE_KEY = PREFERENCE_KEYS.theme;

function resolveTheme(setting: ThemeSetting): "dark" | "light" {
  if (setting === "system") {
    if (typeof window === "undefined") return "dark";
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return setting;
}

/** What this tab shows now. The head script has already picked one, so it is null only without storage. */
let current: ThemeSetting | null = null;
const listeners = new Set<() => void>();

const isTheme = (value: string | null): value is ThemeSetting =>
  value === "dark" || value === "light" || value === "system";

/** This tab's choice, or the one kept for later visits (only with "Preferences" consent). */
function rememberedTheme(): ThemeSetting | null {
  try {
    const value =
      window.sessionStorage.getItem(THEME_STORAGE_KEY) ??
      (hasPreferencesConsent() ? window.localStorage.getItem(THEME_STORAGE_KEY) : null);
    return isTheme(value) ? value : null;
  } catch {
    return null;
  }
}

/** Puts the current theme on the page again. Safe to call at any time; does nothing before a choice. */
export function paintTheme() {
  current ??= rememberedTheme();
  if (current)
    document.documentElement.classList.toggle("light", resolveTheme(current) === "light");
}

/**
 * The only way the theme changes. It lasts for this tab, and beyond it only with "Preferences"
 * consent; a signed-in person's choice is also saved to the account (see useTheme).
 */
export function applyTheme(setting: ThemeSetting) {
  if (typeof document === "undefined") return;
  current = setting;
  paintTheme();
  try {
    window.sessionStorage.setItem(THEME_STORAGE_KEY, setting);
    if (hasPreferencesConsent()) window.localStorage.setItem(THEME_STORAGE_KEY, setting);
    else window.localStorage.removeItem(THEME_STORAGE_KEY);
  } catch {
    // Storage unavailable: the theme lasts until the next full page load.
  }
  listeners.forEach((notify) => notify());
}

export function watchTheme(notify: () => void) {
  listeners.add(notify);
  // "System" follows the device while the page is open.
  const media = window.matchMedia("(prefers-color-scheme: light)");
  media.addEventListener("change", paintTheme);
  return () => {
    listeners.delete(notify);
    media.removeEventListener("change", paintTheme);
  };
}

export const themeNow = () => (current ??= rememberedTheme());

/**
 * Runs synchronously in <head>, before the stylesheet and before hydration,
 * so the correct theme class is already present at first paint (no flash).
 * Keep PREFERENCE_KEYS.theme and the consent key in sync with the literals
 * used here -- this string has to stand alone since it runs before any app
 * code loads. It reads the same places as rememberedTheme, then the account's theme, which the server
 * puts on <html> for app pages. What it shows is kept for the tab, so walking from the landing page into
 * the app never changes the theme. It tags weak devices (data-lite) so
 * slow background motion stays off there. On the landing page it also asks for
 * that theme's hero picture early (the file names match styles.css).
 */
export const THEME_INIT_SCRIPT = `(function(){try{var n=navigator;if((n.hardwareConcurrency||8)<=4||(n.deviceMemory||8)<=4||(n.connection&&n.connection.saveData))document.documentElement.setAttribute("data-lite","");var size=window.matchMedia("(max-width: 767px)").matches?"-p":window.matchMedia("(min-resolution: 1.4dppx)").matches?"-l":"";var consent=localStorage.getItem("creatoros-cookie-consent");var d=/^\\/(login|signup|forgot-password|reset-password)?\\/?$/.test(location.pathname)?"system":"dark";d=document.documentElement.getAttribute("data-saved-theme")||d;var s=sessionStorage.getItem("creatoros-theme")||(consent==="accepted"&&localStorage.getItem("creatoros-theme"))||d;var r=s;if(s==="system"){r=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";}if(r==="light"){document.documentElement.classList.add("light");}if(location.pathname==="/"){["sky","ground"].forEach(function(n){var l=document.createElement("link");l.rel="preload";l.as="image";l.type="image/avif";l.setAttribute("fetchpriority","high");l.href="/hero/"+n+"-"+(r==="light"?"day":"night")+size+".avif";document.head.appendChild(l);});}sessionStorage.setItem("creatoros-theme",s);}catch(e){}})();`;
