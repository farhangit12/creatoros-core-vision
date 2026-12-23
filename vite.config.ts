// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { fileURLToPath } from "node:url";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import type { Plugin } from "vite";
import { sentryVitePlugin } from "@sentry/vite-plugin";

const SERVER_ONLY_MODULES = new Set(["pg", "node:crypto", "node:async_hooks"]);

/**
 * Swaps Node-only modules for browser stubs, for client code only. This has to
 * be a resolveId hook: a `resolve.alias` also reached the server build and
 * broke real database writes.
 */
function stubServerModulesForClient(): Plugin {
  const stubPath = fileURLToPath(new URL("./src/lib/browser-stubs.ts", import.meta.url));
  return {
    name: "stub-server-modules-for-client",
    enforce: "pre",
    resolveId(source, _importer, options) {
      if (SERVER_ONLY_MODULES.has(source) && !options.ssr) {
        return stubPath;
      }
      return null;
    },
  };
}

/**
 * Uploads source maps to Sentry so production stack traces are readable. Only
 * active when SENTRY_AUTH_TOKEN is set at build time (Vercel); without it the
 * build is exactly as before. Source maps are never published (`delete: true`),
 * and an upload failure only warns -- monitoring must never break a deploy.
 */
function sentrySourceMaps(): Plugin[] {
  const authToken = process.env["SENTRY_AUTH_TOKEN"];
  if (!authToken) return [];
  return sentryVitePlugin({
    org: "creatoros-ai",
    project: "creatoros-core-vision",
    url: "https://de.sentry.io",
    authToken,
    telemetry: false,
    sourcemaps: { delete: true },
    errorHandler: (error) => console.warn(`[sentry] source map upload skipped: ${error.message}`),
  }) as Plugin[];
}

export default defineConfig({
  // Force-pin the Vercel build target (Vercel Build Output API v3) instead of
  // the platform default (`cloudflare-module`) — this branch (`platform/vercel`)
  // migrates the deploy target off Cloudflare Workers. `feature/v1-functional`
  // is unaffected since it doesn't have this override.
  nitro: { preset: "vercel" },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
    // The platform's default import-protection denies any client import from
    // **/server/**. src/lib/server/*.ts only exports createServerFn RPC stubs
    // (Phase 2B persistence layer) that route files must import client-side,
    // so exclude that folder specifically while keeping the blanket rule
    // for everything else.
    importProtection: {
      client: {
        excludeFiles: ["**/node_modules/**", "**/lib/server/**"],
      },
    },
  },
  // src/lib/server/*.ts files also import the database and auth code. Production
  // builds drop that from the browser bundle, but dev mode does not, so those
  // modules are stubbed there (see browser-stubs.ts).
  // sentrySourceMaps() must stay last.
  plugins: [stubServerModulesForClient(), ...sentrySourceMaps()],
  vite: {
    optimizeDeps: {
      exclude: ["pg"],
    },
  },
});
