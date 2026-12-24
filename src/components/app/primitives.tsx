import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-6 sm:flex sm:justify-between">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-[28px] sm:text-[32px] font-medium leading-tight tracking-[-0.03em] text-foreground">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 text-[14px] leading-relaxed text-text-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
    </header>
  );
}

export function SectionLabel({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex min-h-8 items-center justify-between gap-4">
      <h2 className="text-[16px] font-medium tracking-[-0.01em] text-foreground">{children}</h2>
      {aside}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl bg-surface p-4 sm:px-5",
        className,
      )}
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-tint text-accent-brand">
        <Icon className="size-[18px]" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <p className="text-[15px] font-medium text-foreground">{title}</p>
        <p className="mt-0.5 text-[14px] leading-relaxed text-text-muted">{description}</p>
      </div>
      {action}
    </div>
  );
}
