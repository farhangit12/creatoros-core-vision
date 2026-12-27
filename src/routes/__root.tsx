import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import geist from "../assets/fonts/geist-latin-wght-normal.woff2?url";
import appCss from "../styles.css?url";
import { paintTheme, THEME_INIT_SCRIPT } from "../lib/theme";
import { BUFFER_POLYFILL_SCRIPT } from "../lib/buffer-polyfill";
import { CookieNotice } from "../components/cookie-notice";
import { absoluteAssetUrl } from "../lib/canonical";
import { reportClientError } from "../lib/sentry-client";

function NotFoundComponent() {
  return (
    <div className="horizon flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  useEffect(() => reportClientError(error), [error]);
  const router = useRouter();

  return (
    <div className="horizon flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "CreatorOS AI — One workspace for creators" },
      {
        name: "description",
        content:
          "CreatorOS AI is one workspace for creators: plan content, write scripts, and make pictures and thumbnails with AI.",
      },
      { name: "author", content: "CreatorOS AI" },
      { property: "og:title", content: "CreatorOS AI" },
      {
        property: "og:description",
        content: "Everything you create. One workspace.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "CreatorOS AI" },
      { property: "og:image", content: absoluteAssetUrl("/share.jpg") },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      {
        property: "og:image:alt",
        content: "CreatorOS AI. Everything you create. One workspace.",
      },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: absoluteAssetUrl("/share.jpg") },
      { name: "robots", content: "index, follow" },
      {
        name: "google-site-verification",
        content: "cRjZBdhci1APkBVc6iCNb1OQvOdJBA8uRINqvCXfbo0",
      },
    ],
    links: [
      { rel: "preload", href: geist, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/favicon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

/** The account's theme on app pages, for the head script. Set by the check in _app.tsx. */
const savedTheme = (matches: { context: unknown }[]) =>
  matches.map((m) => (m.context as { user?: { theme?: string } }).user?.theme).find(Boolean);

function RootShell({ children }: { children: ReactNode }) {
  const theme = useRouterState({ select: (s) => savedTheme(s.matches) });
  // Browsers hide a nonce after loading, so React would report a difference that is not one.
  const script = { nonce: useRouter().options.ssr?.nonce, suppressHydrationWarning: true };
  return (
    <html lang="en" data-saved-theme={theme}>
      <head>
        <script {...script} dangerouslySetInnerHTML={{ __html: BUFFER_POLYFILL_SCRIPT }} />
        <script {...script} dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  // If React ever rebuilds the page, <html> loses the class the head script put on it.
  useEffect(paintTheme);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <CookieNotice />
    </QueryClientProvider>
  );
}
