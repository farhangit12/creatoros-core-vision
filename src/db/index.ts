import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { logger } from "@/lib/server/logger";
import * as schema from "./schema";

// Every wait has a limit, so a stuck connection becomes an error that server.ts can retry, not a page that
// never loads. Idle connections are kept for 30 s because opening one is slow.
const pool = new Pool({
  connectionString: process.env["DATABASE_URL"],
  max: 5,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  query_timeout: 8_000,
});

// After an error, pg closes a connection politely, which never finishes when the connection is stuck.
// Destroying the socket frees the slot at once.
pool.on("release", (err, client) => {
  if (!err) return;
  try {
    (
      client as unknown as { connection?: { stream?: { destroy?: () => void } } }
    ).connection?.stream?.destroy?.();
  } catch {
    // best-effort -- the client is already being discarded either way.
  }
});

// Neon closes idle connections when it goes to sleep. The pool replaces them by itself, but without a
// listener Node treats this event as an uncaught error and stops the whole server process.
pool.on("error", (error) => {
  logger.warn("Idle database connection closed", { reason: error.message });
});

export const db = drizzle(pool, { schema });
