export type CookieConsentChoice = "accepted" | "rejected";

const CONSENT_STORAGE_KEY = "creatoros-cookie-consent";

/** Everything the optional "Preferences" choice covers. Saying no removes all of it. */
export const PREFERENCE_KEYS = { theme: "creatoros-theme", panel: "creatoros-panel" } as const;

/**
 * The recorded choice for the "Preferences" category (PREFERENCE_KEYS). Necessary cookies (the session
 * auth cookie) are never gated on this, since they're required for the
 * service the user explicitly asked for and are exempt from consent under
 * ePrivacy-style rules. Returns null when the user hasn't decided yet.
 */
export function getCookieConsent(): CookieConsentChoice | null {
  try {
    const value = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    return value === "accepted" || value === "rejected" ? value : null;
  } catch {
    return null;
  }
}

export function setCookieConsent(choice: CookieConsentChoice) {
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, choice);
    if (choice === "rejected")
      for (const key of Object.values(PREFERENCE_KEYS)) window.localStorage.removeItem(key);
  } catch {
    // Best-effort -- if storage is unavailable the banner will just reappear next visit.
  }
}

/** Undecided is treated as "not consented" (opt-in, not opt-out) -- the safer default. */
export function hasPreferencesConsent(): boolean {
  return getCookieConsent() === "accepted";
}

const REOPEN_EVENT = "creatoros:cookie-choices";

/** Shows the cookie choices again, so saying no later is as easy as saying yes was. */
export function openCookieChoices() {
  window.dispatchEvent(new Event(REOPEN_EVENT));
}

export function onOpenCookieChoices(show: () => void): () => void {
  window.addEventListener(REOPEN_EVENT, show);
  return () => window.removeEventListener(REOPEN_EVENT, show);
}
