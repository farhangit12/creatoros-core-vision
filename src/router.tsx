import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { routeTree } from "./routeTree.gen";
import { cspNonceStorage } from "./lib/server/csp-nonce";
import { initSentryClient } from "./lib/sentry-client";

const getNonce = createIsomorphicFn().server(() => cspNonceStorage.getStore());

export const getRouter = () => {
  initSentryClient();
  const queryClient = new QueryClient();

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
