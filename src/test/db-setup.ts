import { execFileSync } from "node:child_process";
import { Client } from "pg";

/** Creates an empty local database with the current schema for one test run, and removes it afterwards. */
export default async function setup() {
  const url = new URL(process.env["TEST_DATABASE_URL"] ?? "");
  // Never a remote (possibly real) database.
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error("TEST_DATABASE_URL must point at a local Postgres.");
  }
  const name = `creatoros_test_${Date.now()}`;
  const admin = new Client({ connectionString: url.href });
  await admin.connect();
  await admin.query(`create database ${name}`);

  url.pathname = `/${name}`;
  process.env["DATABASE_URL"] = url.href;
  const args = ["drizzle-kit", "export", "--dialect", "postgresql", "--schema", "src/db/schema.ts"];
  const schema = new Client({ connectionString: url.href });
  await schema.connect();
  await schema.query(execFileSync("npx", args, { encoding: "utf8" }));
  await schema.end();

  return async () => {
    await admin.query(`drop database ${name} with (force)`);
    await admin.end();
  };
}
