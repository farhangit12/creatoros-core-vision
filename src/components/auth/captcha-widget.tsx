import { useEffect, useRef, useState } from "react";
import { TURNSTILE_SITE_KEY } from "@/lib/captcha";

type Turnstile = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (widgetId: string) => void;
};

let script: Promise<Turnstile> | undefined;

function loadTurnstile(): Promise<Turnstile> {
  script ??= new Promise<Turnstile>((resolve, reject) => {
    const element = document.createElement("script");
    element.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    element.async = true;
    element.onload = () => resolve((window as unknown as { turnstile: Turnstile }).turnstile);
    element.onerror = () => {
      script = undefined;
      element.remove();
      reject(new Error("Turnstile did not load"));
    };
    document.head.append(element);
  });
  return script;
}

export function CaptchaWidget({ onToken }: { onToken: (token: string | null) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let remove: (() => void) | undefined;
    let unmounted = false;
    loadTurnstile()
      .then((turnstile) => {
        if (unmounted || !container.current) return;
        const id = turnstile.render(container.current, {
          sitekey: TURNSTILE_SITE_KEY,
          size: "flexible",
          callback: onToken,
          "expired-callback": () => onToken(null),
        });
        remove = () => turnstile.remove(id);
      })
      .catch(() => {
        if (!unmounted) setFailed(true);
      });
    return () => {
      unmounted = true;
      remove?.();
    };
  }, [onToken]);

  return (
    <div ref={container} className="min-h-[65px]">
      {failed ? (
        <p role="alert" className="text-xs text-danger">
          The security check didn't load. Turn off any ad blocker for this page and reload it.
        </p>
      ) : null}
    </div>
  );
}
