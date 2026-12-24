import { createContext, use, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Pages that put their own controls in the left panel. */

export const PANEL_PAGES: ReadonlySet<string> = new Set([
  "/chat",
  "/script-studio",
  "/image-studio",
  "/thumbnail-studio",
  "/ai-memory",
]);

type PagePanelState = {
  /** Where the page's controls go, or null while the panel is collapsed. */
  slot: HTMLElement | null;
  collapsed: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
};

// eslint-disable-next-line react-refresh/only-export-components
export const PagePanelContext = createContext<PagePanelState>({
  slot: null,
  collapsed: false,
  open: false,
  setOpen: () => {},
});

function useIsDesktop() {
  const [desktop, setDesktop] = useState<boolean | null>(null);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return desktop;
}

/** A page's own controls: in the left panel on a laptop, in a bottom sheet on a phone. */
export function PagePanel({ title, children }: { title: string; children: ReactNode }) {
  const { slot, collapsed, open, setOpen } = use(PagePanelContext);
  const desktop = useIsDesktop();
  useEffect(() => () => setOpen(false), [setOpen]);

  if (desktop === null) return null;
  if (desktop && !collapsed) {
    return slot
      ? createPortal(
          <section aria-label={title} className="flex min-h-full flex-col">
            {children}
          </section>,
          slot,
        )
      : null;
  }
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        side={desktop ? "left" : "bottom"}
        aria-describedby={undefined}
        className={cn(
          "flex flex-col overflow-y-auto border-border p-5",
          desktop ? "w-80" : "max-h-[88svh] rounded-t-3xl",
        )}
      >
        <SheetTitle className="text-[16px] font-medium">{title}</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}

/** Opens those controls where the left panel is not showing them. */
export function PagePanelButton({ children }: { children: ReactNode }) {
  const { collapsed, setOpen } = use(PagePanelContext);
  return (
    <Button
      variant="outline"
      onClick={() => setOpen(true)}
      className={cn("h-11 shrink-0 rounded-full px-4", !collapsed && "lg:hidden")}
    >
      {children}
    </Button>
  );
}
