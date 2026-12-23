import { Link, useRouterState } from "@tanstack/react-router";
import { launcherItems } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Large labelled icons: the dashboard's starting point, and the top of the phone sheet. */
export function Launcher({
  onNavigate,
  className,
}: {
  onNavigate?: () => void;
  className?: string;
}) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav aria-label="Create">
      <ul className={cn("grid grid-cols-4 gap-x-2 gap-y-5", className)}>
        {launcherItems.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              {...(onNavigate ? { onClick: onNavigate } : {})}
              aria-current={pathname === item.to ? "page" : undefined}
              className="group flex flex-col items-center gap-2.5 rounded-3xl text-center text-[12px] leading-tight text-text-muted transition-colors hover:text-foreground aria-[current=page]:text-foreground sm:text-[13px]"
            >
              <span
                className={cn(
                  "grid size-[62px] place-items-center rounded-[22px] bg-surface text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-[transform,background-color] duration-200 ease-os group-hover:-translate-y-1 group-hover:bg-accent-tint group-active:translate-y-0 group-active:scale-95 group-aria-[current=page]:bg-accent-tint group-aria-[current=page]:text-accent-brand sm:size-[76px] sm:rounded-[26px]",
                  item.soon && "text-text-muted",
                )}
              >
                <item.icon className="size-6 sm:size-7" strokeWidth={1.6} aria-hidden="true" />
              </span>
              <span>
                {item.label}
                {item.soon ? <span className="block text-[12px] text-text-muted">Soon</span> : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The same places as a slim row, on every page except the dashboard. */
export function Dock() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav aria-label="Create" className="hidden lg:block">
      <ul className="flex items-center gap-0.5 rounded-full bg-surface p-1 shadow-[inset_0_0_0_1px_var(--border)]">
        {launcherItems.map((item) => {
          const active = pathname === item.to;
          return (
            <li key={item.to}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    to={item.to}
                    aria-label={item.soon ? `${item.label}, soon` : item.label}
                    aria-current={active ? "page" : undefined}
                    className="flex h-10 min-w-10 items-center justify-center gap-2 rounded-full px-2.5 text-[13px] font-medium text-text-muted transition-colors hover:bg-surface-2 hover:text-foreground aria-[current=page]:bg-accent-tint aria-[current=page]:text-accent-brand"
                  >
                    <item.icon className="size-[18px]" strokeWidth={1.7} aria-hidden="true" />
                    {active ? <span className="max-xl:hidden">{item.label}</span> : null}
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  {item.label}
                  {item.soon ? " · Soon" : ""}
                </TooltipContent>
              </Tooltip>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
