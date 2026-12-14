import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Moon, Sun } from "lucide-react";
import { BrandLockup } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { applyTheme } from "@/lib/theme";

function ThemeToggle() {
  const [light, setLight] = useState<boolean | null>(null);
  useEffect(() => {
    setLight(document.documentElement.classList.contains("light"));
  }, []);
  return (
    <button
      type="button"
      aria-label={light ? "Switch to dark theme" : "Switch to light theme"}
      onClick={() => {
        const next = !light;
        applyTheme(next ? "light" : "dark");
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
    <header className="mx-auto flex h-16 w-full max-w-[1120px] items-center justify-between px-5 sm:px-8">
      <Link to="/" className="flex items-center">
        <BrandLockup />
      </Link>
      <nav className="flex items-center gap-1 sm:gap-2">
        <a
          href="/#about"
          className="hidden h-11 items-center rounded-full px-3 text-[14px] text-text-muted transition-colors hover:text-foreground sm:flex"
        >
          About
        </a>
        <ThemeToggle />
        <Button asChild variant="ghost" size="sm" className="rounded-full text-[14px]">
          <Link to="/login">Sign in</Link>
        </Button>
        <Button asChild size="sm" className="rounded-full text-[14px]">
          <Link to="/signup">Get Started</Link>
        </Button>
      </nav>
    </header>
  );
}
