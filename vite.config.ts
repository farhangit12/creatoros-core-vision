import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, type Plugin } from "vite";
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

export default defineConfig(({ command }) => ({
  plugins: [
    stubServerModulesForClient(),
    tailwindcss(),
    tanstackStart({
      // src/server.ts wraps the default server entry with error handling and headers.
      server: { entry: "server" },
      // Browser code may not import **/server/** files. src/lib/server is the exception: route
      // files import its createServerFn stubs.
      importProtection: {
        behavior: "error",
        client: {
          files: ["**/server/**"],
          specifiers: ["server-only"],
          excludeFiles: ["**/node_modules/**", "**/lib/server/**"],
        },
      },
    }),
    // The server runs in Singapore, next to the database (Neon aws-ap-southeast-1). From Vercel's default,
    // Washington, every query took about 0.22 s. If the database moves, change this too.
    ...(command === "build"
      ? [nitro({ preset: "vercel", vercel: { functions: { regions: ["sin1"] } } })]
      : []),
    react(),
    ...sentrySourceMaps(), // must stay last
  ],
  css: { transformer: "lightningcss" },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    dedupe: ["react", "react-dom", "@tanstack/react-query", "@tanstack/query-core"],
  },
  optimizeDeps: { exclude: ["pg"] },
  server: { port: 8080 },
}));
