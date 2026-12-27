import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Moon, Sun } from "lucide-react";
import { BrandLockup } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { applyTheme } from "@/lib/theme";

/** Fetches the other theme's sky, mountain and clouds first, or they would blink out during the change. */
async function loadOtherScene() {
  const style = getComputedStyle(document.documentElement);
  const ready = ["--sky", "--ground"].map((name) => {
    const url = /\/hero\/[\w-]+\.avif/.exec(style.getPropertyValue(name))?.[0] ?? "";
    const image = new Image();
    image.src = url.replace(/night|day/, (time) => (time === "day" ? "night" : "day"));
    return image.decode().catch(() => undefined);
  });
  await Promise.race([Promise.all(ready), new Promise((done) => setTimeout(done, 1500))]);
}

function ThemeToggle() {
  const [light, setLight] = useState<boolean | null>(null);
  useEffect(() => {
    setLight(document.documentElement.classList.contains("light"));
  }, []);
  return (
    <button
      type="button"
      aria-label={light ? "Switch to dark theme" : "Switch to light theme"}
      onPointerEnter={() => void loadOtherScene()}
      onClick={async () => {
        const next = !light;
        await loadOtherScene();
        const change = () => applyTheme(next ? "light" : "dark");
        // Day fades into night where the browser can do it.
        if ("startViewTransition" in document) document.startViewTransition(change);
        else change();
        setLight(next);
      }}
      className="grid size-11 cursor-pointer place-items-center rounded-full text-text-muted transition-colors hover:bg-surface-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {light ? <Moon className="size-4" /> : <Sun className="size-4" />}
    </button>
  );
}

export function PublicNav() {
  return (
    <header className="mx-auto w-full max-w-[1120px] px-3 pt-3 max-[389px]:px-2 sm:px-8 sm:pt-5">
      <div className="flex h-[60px] items-center justify-between rounded-full bg-surface pl-3 pr-2 max-[389px]:pl-2 sm:pl-4 shadow-[inset_0_0_0_1px_var(--border)]">
        <Link to="/" className="flex h-11 min-w-11 items-center">
          {/* The narrowest phones have room for the sign only; screen readers still say the name. */}
          <BrandLockup className="max-[389px]:gap-1.5 max-[349px]:[&>span]:sr-only" />
        </Link>
        <nav className="flex items-center sm:gap-1">
          <a
            href="/#about"
            className="hidden h-11 items-center rounded-full px-4 text-[14px] text-foreground transition-colors hover:bg-surface-2 sm:flex"
          >
            About
          </a>
          <ThemeToggle />
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-11 text-foreground hover:bg-surface-2 hover:text-foreground rounded-full px-3 text-[14px] max-[389px]:px-2 sm:px-5"
          >
            <Link to="/login">Sign in</Link>
          </Button>
          <Button
            asChild
            size="sm"
            className="h-11 rounded-full px-3 text-[14px] max-[389px]:px-2 sm:px-5"
          >
            <Link to="/signup">Get Started</Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}
