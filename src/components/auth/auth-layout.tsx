import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { BrandLockup } from "@/components/brand/logo";
import { Atmosphere } from "@/components/brand/atmosphere";
import { Mascot } from "@/components/brand/mascot";

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="world relative min-h-screen overflow-hidden bg-background">
      <Atmosphere />
      <div className="relative z-10 grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
        <aside className="hidden flex-col justify-between px-12 py-12 lg:flex xl:px-20">
          <Link to="/" className="w-fit">
            <BrandLockup />
          </Link>
          <div>
            <div className="flex items-end gap-3">
              <Mascot kind="scribe" className="float size-16" />
              <Mascot kind="lens" className="float float-b size-16" />
              <Mascot kind="planner" className="float float-c size-16" />
            </div>
            <p className="mt-10 font-display text-[clamp(3rem,4.6vw,4.5rem)] leading-[0.98] tracking-[-0.015em] text-foreground text-balance">
              Everything you create.
              <br />
              <em className="text-accent-brand">One workspace.</em>
            </p>
            <p className="mt-6 max-w-md text-[16px] leading-relaxed text-text-muted">
              Plan your content, write scripts and chat with AI, generate images and thumbnails, and
              keep every file and project together.
            </p>
          </div>
          <p className="text-[13px] text-text-subtle">© 2026 CreatorOS AI</p>
        </aside>

        <main className="flex items-center justify-center px-5 py-12 lg:bg-surface/50">
          <div className="w-full max-w-[420px]">
            <Link to="/" className="mb-8 flex justify-center lg:hidden">
              <BrandLockup />
            </Link>

            <div className="rounded-3xl border border-border bg-surface p-7 shadow-floating sm:p-9">
              <h1 className="font-display text-[34px] leading-[1.05] tracking-[-0.01em] text-foreground">
                {title}
              </h1>
              <p className="mt-2.5 text-[14px] leading-relaxed text-text-muted">{subtitle}</p>
              <div className="mt-7">{children}</div>
            </div>

            {footer ? (
              <p className="mt-6 text-center text-[14px] text-text-muted">{footer}</p>
            ) : null}
          </div>
        </main>
      </div>
    </div>
  );
}
