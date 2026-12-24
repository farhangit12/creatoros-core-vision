import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter, type AnyRoute } from "@tanstack/react-router";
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
import { markSpace } from "@/lib/space-morph";
import { launcherItems, panelFooter, panelGroups } from "@/lib/navigation";
import { useShownPath } from "@/lib/shown-path";
import { cn } from "@/lib/utils";
import { applyTheme, type ThemeSetting } from "@/lib/theme";

const SETTINGS_QUERY_KEY = ["user-settings"] as const;
const PANEL_STORAGE_KEY = "creatoros-panel";

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const pathname = useShownPath();
  const router = useRouter();
  const isChat = pathname === "/chat";
  const isHome = pathname === "/dashboard";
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

  useEffect(
    () =>
      router.subscribe("onBeforeNavigate", ({ fromLocation, toLocation }) =>
        markSpace(fromLocation?.pathname ?? "", toLocation.pathname),
      ),
    [router],
  );

  // Once the first page is quiet, fetch the code of the others, so a typed command opens at once.
  useEffect(() => {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (connection?.saveData) return;
    const timer = setTimeout(() => {
      for (const { to } of [...launcherItems, ...panelGroups.flat(), ...panelFooter]) {
        const route = (router.routesByPath as unknown as Record<string, AnyRoute>)[to];
        if (!route) continue;
        void Promise.resolve(router.loadRouteChunk(route)).catch(() => undefined);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [router]);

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
          className={cn(
            "paper sticky top-0 hidden h-screen shrink-0 py-3 pl-3 transition-[width] duration-300 ease-os lg:block",
            collapsed ? "w-[80px]" : "w-[292px]",
          )}
        >
          <SidebarNav collapsed={collapsed} onToggle={togglePanel} slotRef={setSlot} />
        </aside>

        <Sheet open={mobileNav} onOpenChange={setMobileNav}>
          <SheetContent
            side="bottom"
            aria-describedby={undefined}
            className="paper max-h-[88svh] overflow-y-auto rounded-t-3xl border-border p-0"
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
              "flex min-w-0 flex-1 flex-col px-2 pb-2 text-foreground sm:px-3 lg:pb-3 lg:pl-4",
              isHome && "px-4 pb-24 sm:px-6 lg:pb-[104px] lg:pr-6",
            )}
          >
            <div
              style={isHome ? undefined : { viewTransitionName: "workspace" }}
              className={cn(
                "mx-auto w-full",
                isHome
                  ? "flex max-w-[1180px] flex-1 flex-col"
                  : "paper sheet flex-1 rounded-[24px] px-4 pt-6 sm:px-7 lg:rounded-[28px] lg:px-9 lg:pt-8",
                !isHome && (isChat ? "pb-[60px]" : PANEL_PAGES.has(pathname) ? "pb-20" : "pb-28"),
              )}
            >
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
