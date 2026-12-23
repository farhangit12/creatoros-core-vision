import { sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { db } from "@/db";

it("survives the server closing an idle connection, as Neon does when it sleeps", async () => {
  const connect = () => db.execute(sql`select pg_backend_pid()::int as pid`);
  // Two connections open at once, so one can close the other while it is idle.
  const [first, second] = await Promise.all([connect(), connect()]);
  const pids = [first.rows[0]!["pid"], second.rows[0]!["pid"]];
  expect(pids[0]).not.toBe(pids[1]);
  await db.execute(
    sql`select pg_terminate_backend(pid) from pg_stat_activity
        where pid in (${pids[0]}, ${pids[1]}) and pid <> pg_backend_pid()`,
  );
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect((await connect()).rows).toHaveLength(1);
});
