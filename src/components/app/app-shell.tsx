import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { SidebarNav } from "@/components/app/app-sidebar";
import { Topbar } from "@/components/app/topbar";
import { PANEL_PAGES, PagePanelContext } from "@/components/app/page-panel";
import { CommandBar } from "@/components/app/command-bar";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { getUserSettings } from "@/lib/server/settings";
import { hasPreferencesConsent } from "@/lib/cookie-consent";
import { cn } from "@/lib/utils";
import { applyTheme, type ThemeSetting } from "@/lib/theme";

const SETTINGS_QUERY_KEY = ["user-settings"] as const;
const PANEL_STORAGE_KEY = "creatoros-panel";

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isChat = pathname === "/chat";
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const pagePanel = useMemo(
    () => ({ slot, collapsed, open: panelOpen, setOpen: setPanelOpen }),
    [slot, collapsed, panelOpen],
  );

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(PANEL_STORAGE_KEY) === "closed");
    } catch {
      // Storage unavailable: the panel starts open.
    }
  }, []);
  const togglePanel = () => {
    const next = !collapsed;
    setCollapsed(next);
    // Remembered only with "Preferences" consent, like the theme.
    try {
      if (hasPreferencesConsent()) {
        window.localStorage.setItem(PANEL_STORAGE_KEY, next ? "closed" : "open");
      } else {
        window.localStorage.removeItem(PANEL_STORAGE_KEY);
      }
    } catch {
      // Storage unavailable: the choice lasts for this visit.
    }
  };

  const getUserSettingsFn = useServerFn(getUserSettings);
  const { data: settings } = useQuery({
    queryKey: SETTINGS_QUERY_KEY,
    queryFn: () => getUserSettingsFn(),
  });

  const theme = settings?.theme;
  useEffect(() => {
    if (!theme) return;
    applyTheme(theme as ThemeSetting);
    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => applyTheme("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [theme]);

  return (
    <TooltipProvider delayDuration={200}>
      <div className="horizon flex min-h-screen w-full">
        <aside
          style={{ viewTransitionName: "panel" }}
          className={cn(
            "sticky top-0 hidden h-screen shrink-0 py-3 pl-3 transition-[width] duration-300 ease-os lg:block",
            collapsed ? "w-[80px]" : "w-[292px]",
          )}
        >
          <SidebarNav collapsed={collapsed} onToggle={togglePanel} slotRef={setSlot} />
        </aside>

        <Sheet open={mobileNav} onOpenChange={setMobileNav}>
          <SheetContent
            side="bottom"
            aria-describedby={undefined}
            className="max-h-[88svh] overflow-y-auto rounded-t-3xl border-border p-0"
          >
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SidebarNav sheet onNavigate={() => setMobileNav(false)} />
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar
            theme={theme as ThemeSetting | undefined}
            onOpenMobileNav={() => setMobileNav(true)}
          />
          <main
            className={cn(
              "min-w-0 flex-1 px-4 pt-2 sm:px-6 lg:px-8",
              isChat ? "pb-[4.75rem]" : PANEL_PAGES.has(pathname) ? "pb-24" : "pb-32",
            )}
          >
            <div className="mx-auto w-full max-w-[1360px]">
              <PagePanelContext value={pagePanel}>{children}</PagePanelContext>
            </div>
          </main>
        </div>
      </div>
      <CommandBar
        panelSpace={collapsed ? 80 : 292}
        compact={PANEL_PAGES.has(pathname)}
        cornered={!isChat}
        shortcutEnabled={settings?.keyboardFirstMode ?? true}
      />
      <Toaster position="top-right" offset={{ top: 76 }} />
    </TooltipProvider>
  );
}
