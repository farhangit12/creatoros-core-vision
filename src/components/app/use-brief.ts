import { useEffect } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import type { Brief } from "@/lib/brief";

/** Fills a studio with what the person typed in the command bar. Nothing is generated or sent. */
export function useBrief(
  to: "/script-studio" | "/image-studio" | "/thumbnail-studio",
  fill: (brief: Brief) => void,
) {
  const navigate = useNavigate();
  const brief = useRouterState({ select: (s) => s.location.state.brief });
  useEffect(() => {
    if (!brief) return;
    fill(brief);
    // Used once: going back or refreshing must not fill it again.
    void navigate({ to, search: {}, replace: true, viewTransition: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brief]);
}

/** The page was opened with something else to show (a brief, or an older creation), so no draft goes back in. */
export function useOpensWithOther(): boolean {
  return useRouterState({
    select: ({ location }) => Boolean(location.state.brief || "reedit" in location.search),
  });
}
