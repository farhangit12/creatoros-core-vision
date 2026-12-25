// Measures speed on your own computer. Never point it at the live site: it would use up the free allowance that
// real people share.
//
// Usage: npm run dev (in one terminal), then in another:
//   node scripts/loadtest.mjs

import autocannon from "autocannon";

const baseUrl = process.env.BASE_URL ?? "http://localhost:8081";

const targets = [
  { title: "GET / (SSR landing page)", path: "/" },
  { title: "GET /api/health", path: "/api/health" },
];

for (const target of targets) {
  console.log(`\n=== ${target.title} ===`);
  const result = await autocannon({
    url: `${baseUrl}${target.path}`,
    connections: 10,
    duration: 10,
  });
  console.log(autocannon.printResult(result));
}
