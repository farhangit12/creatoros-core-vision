import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { applyTheme, themeNow } from "@/lib/theme";
import {
  getCookieConsent,
  hasPreferencesConsent,
  onOpenCookieChoices,
  setCookieConsent,
  type CookieConsentChoice,
} from "@/lib/cookie-consent";

/**
 * A real accept/reject cookie control, not just a dismissible FYI banner.
 * "Necessary" (the session auth cookie) can't be turned off -- it's required
 * for the account features you're explicitly using, and is exempt from
 * consent requirements. "Preferences" (theme and side panel) is the
 * only category that's actually optional, and rejecting it removes what was
 * kept at once. Yes and no look the same, and "Cookie choices" in the footer
 * and in Settings opens this again. No advertising or
 * tracking cookies exist to ask consent for.
 */
export function CookieNotice() {
  const [decided, setDecided] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [preferencesChoice, setPreferencesChoice] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDecided(getCookieConsent() !== null);
    return onOpenCookieChoices(() => {
      setPreferencesChoice(hasPreferencesConsent());
      setExpanded(true);
      setDecided(false);
      requestAnimationFrame(() => box.current?.focus());
    });
  }, []);

  if (decided) return null;

  function decide(choice: CookieConsentChoice) {
    setCookieConsent(choice);
    if (choice === "accepted") {
      // Keep the theme already chosen, now that it may outlast this tab.
      const theme = themeNow();
      if (theme) applyTheme(theme);
    }
    setDecided(true);
  }

  return (
    <div
      ref={box}
      data-cookie-notice=""
      role="region"
      aria-label="Cookie choices"
      tabIndex={-1}
      className="fixed inset-x-3 bottom-3 z-50 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[420px] outline-none"
    >
      <div className="rounded-2xl border border-border bg-surface p-4 shadow-floating">
        <div className="flex flex-col gap-3">
          <p className="text-[13px] leading-relaxed text-text-muted">
            We use a necessary session cookie to keep you signed in. We'd also like to remember your
            theme and side panel on this device. That part is up to you.{" "}
            <Link to="/privacy" className="text-accent-brand hover:underline">
              Privacy Policy
            </Link>
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setExpanded((v) => !v)}>
              Customize
            </Button>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => decide("rejected")}>
                Reject non-essential
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => decide("accepted")}>
                Accept all
              </Button>
            </div>
          </div>
        </div>

        {expanded && (
          <div className="mt-4 space-y-3 border-t border-border-subtle pt-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[13px] font-medium text-foreground">Necessary</p>
                <p className="text-[12px] text-text-muted">
                  Session cookie that keeps you signed in. Always on — required for the account
                  features you're using.
                </p>
              </div>
              <span className="mt-0.5 shrink-0 rounded-full bg-surface-muted px-2.5 py-0.5 text-[12px] font-medium text-text-muted">
                Always on
              </span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[13px] font-medium text-foreground">Preferences</p>
                <p className="text-[12px] text-text-muted">
                  Local storage caching your theme choice, and whether the side panel is open, so
                  both apply instantly on your next visit. No tracking or advertising cookies exist.
                </p>
              </div>
              <label className="mt-0.5 flex shrink-0 items-center gap-2 text-[12px] text-text-muted">
                <input
                  type="checkbox"
                  checked={preferencesChoice}
                  onChange={(e) => setPreferencesChoice(e.target.checked)}
                  className="h-4 w-4 rounded border-border"
                />
                {preferencesChoice ? "On" : "Off"}
              </label>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => decide(preferencesChoice ? "accepted" : "rejected")}
              >
                Save choices
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
