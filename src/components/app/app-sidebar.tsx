import { Link } from "@tanstack/react-router";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { panelFooter, panelGroups, type NavItem } from "@/lib/navigation";
import { Monogram, Wordmark } from "@/components/brand/logo";
import { PANEL_PAGES } from "@/components/app/page-panel";
import { Launcher } from "@/components/app/page-icons";
import { UserAvatar } from "@/components/app/user-avatar";
import { useShownPath } from "@/lib/shown-path";
import { cn } from "@/lib/utils";
import { useSession } from "@/lib/auth-client";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const rowClass =
  "flex h-11 items-center gap-3 rounded-2xl px-3 text-[14px] text-text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-foreground aria-[current=page]:bg-accent-tint aria-[current=page]:font-medium aria-[current=page]:text-foreground";

function PanelRow({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
}) {
  const pathname = useShownPath();
  const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
  const link = (
    <Link
      to={item.to}
      {...(onNavigate ? { onClick: onNavigate } : {})}
      aria-current={active ? "page" : undefined}
      {...(collapsed ? { "aria-label": item.label } : {})}
      className={cn(rowClass, collapsed && "justify-center px-0")}
    >
      <item.icon
        className={cn("size-[18px] shrink-0", active && "text-accent-brand")}
        strokeWidth={1.7}
        aria-hidden="true"
      />
      {collapsed ? null : <span className="min-w-0 flex-1 truncate">{item.label}</span>}
    </Link>
  );
  return (
    <li>
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>{link}</TooltipTrigger>
          <TooltipContent side="right">{item.label}</TooltipContent>
        </Tooltip>
      ) : (
        link
      )}
    </li>
  );
}

/** The left panel. On phones (`sheet`) it opens from the bottom with the page icons on top. */
export function SidebarNav({
  collapsed = false,
  onToggle,
  onNavigate,
  sheet = false,
  slotRef,
}: {
  collapsed?: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
  sheet?: boolean;
  /** Receives the element a studio or the chat fills with its own controls. */
  slotRef?: (el: HTMLElement | null) => void;
}) {
  const pathname = useShownPath();
  const pagePanel = !sheet && !collapsed && PANEL_PAGES.has(pathname);
  const { data: session } = useSession();
  const user = session?.user;
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <div
      className={cn(
        "flex flex-col",
        sheet ? "gap-4 px-3 pb-6 pt-14" : "glass h-full rounded-3xl p-3",
      )}
    >
      {sheet ? (
        <Launcher {...(onNavigate ? { onNavigate } : {})} />
      ) : (
        <div
          className={cn("mb-4 flex shrink-0 items-center gap-1", collapsed && "flex-col-reverse")}
        >
          <Link
            to="/dashboard"
            className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-2xl px-2"
            {...(collapsed ? { "aria-label": "Cognition AI" } : {})}
          >
            <Monogram className="size-7 shrink-0" />
            {collapsed ? null : <Wordmark />}
          </Link>
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-2xl text-text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
          >
            <ToggleIcon className="size-[18px]" strokeWidth={1.7} />
          </button>
        </div>
      )}

      {pagePanel ? (
        <>
          <div
            ref={slotRef}
            style={{ viewTransitionName: "panel" }}
            className="-mx-1 min-h-0 flex-1 overflow-y-auto px-2 pb-3"
          />
          <nav aria-label="Primary" className="shrink-0 border-t border-border-subtle pt-2">
            <ul className="flex justify-between">
              {[...panelGroups.flat(), ...panelFooter].map((item) => (
                <li key={item.to}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Link
                        to={item.to}
                        aria-label={item.label}
                        className="grid h-11 w-7 place-items-center rounded-xl text-text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
                      >
                        <item.icon className="size-[18px]" strokeWidth={1.7} aria-hidden="true" />
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent>{item.label}</TooltipContent>
                  </Tooltip>
                </li>
              ))}
            </ul>
          </nav>
        </>
      ) : (
        <>
          <nav
            aria-label="Primary"
            {...(sheet ? {} : { style: { viewTransitionName: "panel" } })}
            className={cn(
              "flex-1",
              !sheet && "overflow-y-auto",
              // Still scrolls; a scrollbar beside a column of icons is only clutter.
              collapsed && "[scrollbar-width:none]",
            )}
          >
            {panelGroups.map((group, i) => (
              <ul key={group[0]?.to} className={cn("space-y-0.5", i > 0 && "mt-6")}>
                {group.map((item) => (
                  <PanelRow
                    key={item.to}
                    item={item}
                    collapsed={collapsed}
                    onNavigate={onNavigate}
                  />
                ))}
              </ul>
            ))}
          </nav>

          <div className={cn("shrink-0", !sheet && "pt-3")}>
            <ul className="space-y-0.5">
              {panelFooter.map((item) => (
                <PanelRow key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
              ))}
            </ul>
            <Link
              to="/profile"
              {...(onNavigate ? { onClick: onNavigate } : {})}
              {...(collapsed ? { "aria-label": "Profile" } : {})}
              className={cn(rowClass, "mt-0.5 h-14 px-2", collapsed && "justify-center px-0")}
            >
              <UserAvatar />
              {collapsed ? null : (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-foreground">{user?.name ?? "Loading…"}</span>
                  <span className="block truncate text-[12px] font-normal text-text-muted">
                    {user?.email ?? ""}
                  </span>
                </span>
              )}
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
