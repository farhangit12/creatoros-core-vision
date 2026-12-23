// Repeatable production smoke test -- see docs/OPERATIONS.md.
// Usage: BASE_URL=https://creatoros-core-vision.vercel.app node scripts/smoke-test.mjs
// (defaults to local dev if BASE_URL isn't set)

const baseUrl = (process.env.BASE_URL ?? "http://localhost:8080").replace(/\/$/, "");

const checks = [
  { path: "/", expect: 200 },
  { path: "/login", expect: 200 },
  { path: "/privacy", expect: 200 },
  { path: "/api/health", expect: 200 },
  { path: "/api/auth/get-session", expect: 200 },
  { path: "/signup", expect: 200 },
  { path: "/terms", expect: 200 },
  // Deny by default: signed-out visitors are redirected away from the app, including the AI Memory/Knowledge Base/Agents screens.
  ...["/dashboard", "/chat", "/ai-memory", "/knowledge-base", "/agents", "/settings"].map(
    (path) => ({
      path,
      redirectTo: "/login",
    }),
  ),
  // Baseline security headers are present on pages.
  { path: "/", headers: ["content-security-policy", "x-content-type-options", "x-frame-options"] },
];

let failed = 0;

for (const check of checks) {
  const url = `${baseUrl}${check.path}`;
  try {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    let ok = true;
    let detail = String(response.status);
    if (check.expect !== undefined) {
      ok = response.status === check.expect;
      detail = `${response.status}, expected ${check.expect}`;
    }
    if (check.redirectTo) {
      const location = response.headers.get("location") ?? "";
      ok =
        response.status >= 300 &&
        response.status < 400 &&
        new URL(location, baseUrl).pathname === check.redirectTo;
      detail = `${response.status} -> ${location || "(no location)"}, expected redirect to ${check.redirectTo}`;
    }
    if (check.headers) {
      const missing = check.headers.filter((name) => !response.headers.has(name));
      ok = missing.length === 0;
      detail = missing.length ? `missing headers: ${missing.join(", ")}` : "headers present";
    }
    console.log(`${ok ? "PASS" : "FAIL"}  ${check.path}  (${detail})`);
    if (!ok) failed += 1;
  } catch (error) {
    console.log(`FAIL  ${check.path}  (request error: ${error.message})`);
    failed += 1;
  }
}

if (failed > 0) {
  console.error(`\n${failed} of ${checks.length} checks failed.`);
  process.exit(1);
}
console.log(`\nAll ${checks.length} checks passed against ${baseUrl}.`);
