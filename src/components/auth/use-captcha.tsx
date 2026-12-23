import { useState, type ReactNode } from "react";
import { CaptchaWidget } from "@/components/auth/captcha-widget";
import { TURNSTILE_SITE_KEY } from "@/lib/captcha";

/**
 * Bot check for the auth forms. Render `captcha`, block submitting while `captchaPending`, pass
 * `captchaOptions` as the request's `fetchOptions`, and call `resetCaptcha` after each request, because
 * a token works only once. Does nothing until a Turnstile site key is configured.
 */
export function useCaptcha(): {
  captcha: ReactNode;
  captchaPending: boolean;
  captchaOptions: { headers: Record<string, string> };
  resetCaptcha: () => void;
} {
  const [token, setToken] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  return {
    captcha: TURNSTILE_SITE_KEY ? <CaptchaWidget key={attempt} onToken={setToken} /> : null,
    captchaPending: Boolean(TURNSTILE_SITE_KEY) && !token,
    captchaOptions: { headers: token ? { "x-captcha-response": token } : {} },
    resetCaptcha: () => {
      setToken(null);
      setAttempt((n) => n + 1);
    },
  };
}
