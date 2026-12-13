// Separate from vite.config.ts on purpose: that file wraps the Lovable/TanStack
// Start plugin stack (SSR, nitro), which tests must not load.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
