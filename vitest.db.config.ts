import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests that need a real Postgres: `TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/postgres npm run test:db`.
// They run in a throwaway database on that server (see src/test/db-setup.ts), never in Neon.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["src/**/*.dbtest.ts"],
    // The files share one database, and the shared daily AI allowance counts everyone's rows in it.
    fileParallelism: false,
    globalSetup: ["src/test/db-setup.ts"],
  },
});
