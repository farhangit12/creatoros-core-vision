import { hasPreferencesConsent } from "@/lib/cookie-consent";

export type ThemeSetting = "dark" | "light" | "system";

export const THEME_STORAGE_KEY = "creatoros-theme";

export function resolveTheme(setting: ThemeSetting): "dark" | "light" {
  if (setting === "system") {
    if (typeof window === "undefined") return "dark";
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return setting;
}

/**
 * Applies the resolved theme to the document and, only if the user has
 * accepted the "Preferences" cookie category, caches the raw setting for
 * the next page load's inline init script. Without that consent the theme
 * still applies for the current page view, it just won't survive a reload
 * from local storage (the DB-persisted user_settings.theme, for signed-in
 * users, is unaffected either way -- this only gates the local cache).
 */
export function applyTheme(setting: ThemeSetting) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("light", resolveTheme(setting) === "light");
  try {
    if (hasPreferencesConsent()) {
      window.localStorage.setItem(THEME_STORAGE_KEY, setting);
    } else {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    }
  } catch {
    // localStorage unavailable (private mode / disabled) -- theme just won't survive a reload.
  }
}

/**
 * Runs synchronously in <head>, before the stylesheet and before hydration,
 * so the correct theme class is already present at first paint (no flash).
 * Keep THEME_STORAGE_KEY above and the consent key in sync with the literals
 * used here -- this string has to stand alone since it runs before any app
 * code loads. Only reads the cached theme when "Preferences" cookies were
 * actually accepted; otherwise it defaults to dark, matching applyTheme's
 * refusal to persist without consent. It tags weak devices (data-lite) so
 * slow background motion stays off there. On the landing page it also asks for
 * that theme's hero picture early (the file names match styles.css).
 */
export const THEME_INIT_SCRIPT = `(function(){try{var n=navigator;if((n.hardwareConcurrency||8)<=4||(n.deviceMemory||8)<=4||(n.connection&&n.connection.saveData))document.documentElement.setAttribute("data-lite","");var peak=function(r){return "/hero/peak-"+(r==="light"?"day":"night")+(window.matchMedia("(max-width: 767px)").matches?"-phone":"")+".avif";};var consent=localStorage.getItem("creatoros-cookie-consent");var d=/^\\/(login|signup|forgot-password|reset-password)?\\/?$/.test(location.pathname)?"system":"dark";var s=consent==="accepted"?(localStorage.getItem("creatoros-theme")||d):d;var r=s;if(s==="system"){r=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";}if(r==="light"){document.documentElement.classList.add("light");}if(location.pathname==="/"){var l=document.createElement("link");l.rel="preload";l.as="image";l.type="image/avif";l.setAttribute("fetchpriority","high");l.href=peak(r);document.head.appendChild(l);}}catch(e){}})();`;
