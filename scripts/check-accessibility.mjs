// WCAG 2.2 AA check of the built app in a real browser, using axe-core. Run after `npm run build`:
//   TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/postgres node scripts/check-accessibility.mjs
// It creates a throwaway database on that (local) server with one empty test account. Automatic checks find
// only part of all accessibility problems: keyboard and screen-reader use still need a person.
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AxeBuilder } from "@axe-core/playwright";
import pg from "pg";
import { chromium } from "playwright-core";

const PORT = 3057;
const ORIGIN = `http://localhost:${PORT}`;
const PUBLIC_PAGES = [
  "/",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password?token=test",
  "/help",
  "/privacy",
  "/terms",
  "/accessibility",
];
const APP_PAGES = [
  "/dashboard",
  "/chat",
  "/script-studio",
  "/image-studio",
  "/thumbnail-studio",
  "/projects",
  "/projects/p1",
  "/files",
  "/content-planner",
  "/library",
  "/ai-memory",
  "/knowledge-base",
  "/agents",
  "/ai-usage",
  "/billing",
  "/profile",
  "/settings",
];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const VIEWS = [
  { name: "desktop, dark", theme: "dark", viewport: { width: 1280, height: 900 } },
  { name: "phone, light", theme: "light", viewport: { width: 390, height: 844 } },
];

const adminUrl = new URL(process.env.TEST_DATABASE_URL ?? "");
// Never a remote (possibly real) database.
if (!["127.0.0.1", "localhost"].includes(adminUrl.hostname)) {
  throw new Error("TEST_DATABASE_URL must point at a local Postgres.");
}
const dbName = `creatoros_a11y_${Date.now()}`;
const dbUrl = new URL(adminUrl);
dbUrl.pathname = `/${dbName}`;
const secret = "accessibility-check-only-not-a-real-secret";
Object.assign(process.env, {
  DATABASE_URL: dbUrl.href,
  BETTER_AUTH_SECRET: secret,
  BETTER_AUTH_URL: ORIGIN,
});

const admin = new pg.Client({ connectionString: adminUrl.href });
await admin.connect();
await admin.query(`create database ${dbName}`);

let problems = 0;
let browser;
let client;
let server;
try {
  client = new pg.Client({ connectionString: dbUrl.href });
  await client.connect();
  const schemaArgs = ["drizzle-kit", "export", "--dialect", "postgresql"];
  await client.query(
    execFileSync("npx", [...schemaArgs, "--schema", "src/db/schema.ts"], { encoding: "utf8" }),
  );
  await client.query(`
    insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
      values ('t1', 'Test', 't1@example.test', true, now(), now());
    insert into session (id, token, "userId", "expiresAt", "createdAt", "updatedAt")
      values ('s1', 'tok1', 't1', now() + interval '1 day', now(), now());
    insert into "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
      values ('t2', 'New', 't2@example.test', true, now(), now());
    insert into session (id, token, "userId", "expiresAt", "createdAt", "updatedAt")
      values ('s2', 'tok2', 't2', now() + interval '1 day', now(), now());
    insert into user_settings ("userId", theme) values ('t1', 'dark');
    insert into audit_log (id, "userId", event, metadata) values ('age:t1', 't1', 'age_checked', '{"answer":"ok"}');
    insert into projects (id, "userId", name) values ('p1', 't1', 'Test project');
  `);
  const output = fileURLToPath(new URL("../.vercel/output", import.meta.url));
  const { default: app } = await import(join(output, "functions/__server.func/index.mjs"));
  const types = { ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
  server = http.createServer(async (req, res) => {
    const file = join(output, "static", new URL(req.url, ORIGIN).pathname);
    if (existsSync(file) && statSync(file).isFile()) {
      res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
      res.end(readFileSync(file));
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const response = await app.fetch(
      new Request(ORIGIN + req.url, { method: req.method, headers: req.headers, body }),
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise((resolve) => server.listen(PORT, "127.0.0.1", resolve));

  // CHROME_PATH: any Chromium. Otherwise the installed Google Chrome (GitHub's runners have it).
  browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );
  const cookieFor = (token) =>
    `${token}.${createHmac("sha256", secret).update(token).digest("base64")}`;

  for (const view of VIEWS) {
    // The saved account setting wins over the browser's copy.
    await client.query(`update user_settings set theme = $1`, [view.theme]);
    const check = async (context, path) => {
      const page = await context.newPage();
      const response = await page.goto(ORIGIN + path, { waitUntil: "networkidle" });
      const expected = path.split("?")[0];
      const landed = new URL(page.url()).pathname;
      if (!response.ok() || landed !== expected) {
        problems += 1;
        console.log(`FAIL  ${path} (${view.name}): got ${response.status()} at ${landed}`);
      }
      const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      for (const { id, help, nodes } of violations) {
        problems += nodes.length;
        console.log(`FAIL  ${path} (${view.name}): ${help} [${id}], ${nodes.length} element(s)`);
        for (const node of nodes.slice(0, 5))
          console.log(`        ${node.target.join(" ")}  ${node.any[0]?.message ?? ""}`);
      }
      await page.close();
    };
    for (const [paths, token] of [
      [PUBLIC_PAGES, null],
      [APP_PAGES, "tok1"],
      // Someone who hasn't answered the age question sees it on every page.
      [["/dashboard"], "tok2"],
    ]) {
      const context = await browser.newContext({
        viewport: view.viewport,
        reducedMotion: "reduce",
      });
      // Fonts come from Google; the check must not depend on another site.
      await context.route(
        (url) => url.origin !== ORIGIN,
        (route) => route.abort(),
      );
      await context.addInitScript((theme) => {
        localStorage.setItem("creatoros-cookie-consent", "accepted");
        localStorage.setItem("creatoros-theme", theme);
      }, view.theme);
      if (token) {
        const value = encodeURIComponent(cookieFor(token));
        await context.addCookies([
          { name: "better-auth.session_token", value, domain: "localhost", path: "/" },
        ]);
      }
      // A few pages at a time: fast without overloading a small CI machine.
      const queue = [...paths];
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          for (let path = queue.shift(); path; path = queue.shift()) await check(context, path);
        }),
      );
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await client?.end();
  server?.close();
  await admin.query(`drop database ${dbName} with (force)`);
  await admin.end();
}

if (problems > 0) {
  console.error(`\n${problems} accessibility problem(s) found.`);
  process.exit(1);
}
console.log(
  `\nNo problems found on ${PUBLIC_PAGES.length + APP_PAGES.length} pages, two views each.`,
);
process.exit(0);
