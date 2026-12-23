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
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-6 pb-2 sm:flex sm:justify-between">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-[28px] sm:text-[32px] font-medium leading-tight tracking-[-0.03em] text-foreground">
          {title}
        </h1>
        {description ? (
          <p className="mt-3 text-sm leading-relaxed text-text-muted">{description}</p>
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
        "flex flex-col items-center justify-center rounded-3xl bg-surface px-6 py-12 text-center",
        className,
      )}
    >
      <span className="mb-4 grid size-11 place-items-center rounded-2xl bg-accent-tint text-accent-brand">
        <Icon className="size-[18px]" />
      </span>
      <p className="text-[15px] font-medium text-foreground">{title}</p>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-text-muted">{description}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
