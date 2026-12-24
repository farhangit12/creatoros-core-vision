import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { routeTree } from "./routeTree.gen";
import { cspNonceStorage } from "./lib/server/csp-nonce";
import { initSentryClient } from "./lib/sentry-client";

const getNonce = createIsomorphicFn().server(() => cspNonceStorage.getStore());

export const getRouter = () => {
  initSentryClient();
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Lists stay in memory and show at once on return, then refresh. Two seconds so data asked for
        // while a page opens is not asked for again when it appears.
        gcTime: 30 * 60_000,
        staleTime: 2_000,
        // The default of three tries keeps a broken section on its skeleton for seven seconds.
        retry: 1,
      },
    },
  });

  const nonce = getNonce();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Pointing at a link fetches its page, so the click has nothing to wait for.
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultViewTransition: true,
    ...(nonce ? { ssr: { nonce } } : {}),
  });

  return router;
};
