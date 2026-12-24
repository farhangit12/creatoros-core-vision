import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Bell, Menu, Search } from "lucide-react";
import { pageLabel } from "@/lib/navigation";
import { authClient, useSession } from "@/lib/auth-client";
import { updateUserSettings } from "@/lib/server/settings";
import { applyTheme, type ThemeSetting } from "@/lib/theme";
import { useShownPath } from "@/lib/shown-path";
import { openCommandBar } from "@/lib/intent";
import { Dock } from "@/components/app/page-icons";
import { UserAvatar } from "@/components/app/user-avatar";
import { FeedbackDialog } from "@/components/app/feedback-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const iconButton =
  "relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-text-muted transition-colors hover:bg-surface-2 hover:text-foreground";

export function Topbar({
  theme,
  onOpenMobileNav,
}: {
  theme: ThemeSetting | undefined;
  onOpenMobileNav: () => void;
}) {
  const pathname = useShownPath();
  const queryClient = useQueryClient();
  const updateSettingsFn = useServerFn(updateUserSettings);
  const { data: session } = useSession();
  const user = session?.user;

  const handleSignOut = async () => {
    await authClient.signOut();
    // A full load, so nothing of this account stays in memory.
    window.location.assign("/login");
  };

  // Same saved setting as Settings > Appearance.
  const changeTheme = async (next: ThemeSetting) => {
    applyTheme(next);
    try {
      const saved = await updateSettingsFn({ data: { theme: next } });
      queryClient.setQueryData(["user-settings"], saved);
    } catch {
      applyTheme(theme ?? "dark");
      toast.error("Couldn't save the theme. Try again.");
    }
  };

  return (
    <header className="pointer-events-none sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 px-2 *:pointer-events-auto sm:px-3 lg:h-[72px] lg:pl-4">
      <div className="paper glass flex min-w-0 items-center rounded-full p-0.5 pr-5 lg:hidden">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
          className={iconButton}
        >
          <Menu className="size-5" />
        </button>
        <p className="min-w-0 truncate text-[15px] font-medium text-foreground lg:hidden">
          {pageLabel(pathname)}
        </p>
      </div>
      {pathname === "/dashboard" ? <span className="max-lg:hidden" /> : <Dock />}

      <div className="paper glass flex items-center gap-0.5 rounded-full p-0.5">
        <button type="button" onClick={openCommandBar} aria-label="Search" className={iconButton}>
          <Search className="size-[19px]" strokeWidth={1.7} />
        </button>

        <FeedbackDialog />

        <DropdownMenu>
          <DropdownMenuTrigger aria-label="Notifications" className={iconButton}>
            <Bell className="size-[19px]" strokeWidth={1.7} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 p-0 shadow-popover">
            <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
              <span className="text-[13px] font-medium text-foreground">Notifications</span>
            </div>
            <div className="px-4 py-8 text-center">
              <p className="text-[13px] text-foreground">No notifications yet</p>
              <p className="mt-1 text-[12px] text-text-muted">
                Activity across your workspace will appear here.
              </p>
            </div>
            <div className="border-t border-border-subtle px-4 py-2.5 text-center">
              <Link
                to="/settings"
                search={{ section: "Notifications" }}
                className="text-[12px] text-text-muted transition-colors hover:text-foreground"
              >
                Notification preferences →
              </Link>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Account menu"
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full"
          >
            <UserAvatar />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 shadow-popover">
            <DropdownMenuLabel className="font-normal">
              <p className="text-[13px] text-foreground">{user?.name ?? "Loading…"}</p>
              <p className="text-xs text-text-muted">{user?.email ?? ""}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/profile">Profile</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/settings">Settings</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/billing">Billing</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/ai-usage">AI usage</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/help">Help &amp; FAQ</Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="pb-0 text-xs font-normal text-text-muted">
              Theme
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={theme ?? ""}
              onValueChange={(v) => void changeTheme(v as ThemeSetting)}
            >
              <DropdownMenuRadioItem value="light">Light</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system">System</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={handleSignOut} className="text-danger focus:text-danger">
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
