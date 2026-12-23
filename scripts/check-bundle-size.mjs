// Fails when the browser download grows past its budget. Run after `npm run build`.
// Over budget? Load the new code on demand first; raise a number here only with a reason in the commit.
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const dir = new URL("../.vercel/output/static/assets/", import.meta.url);
const files = readdirSync(dir).map((name) => ({
  name,
  kb: gzipSync(readFileSync(new URL(name, dir))).length / 1024,
}));
const js = files.filter((file) => file.name.endsWith(".js"));
const total = (list) => list.reduce((sum, file) => sum + file.kb, 0);

// Compressed (gzip) KB.
const budgets = [
  ["Largest JavaScript file (every page loads it)", Math.max(...js.map((file) => file.kb)), 195],
  ["All JavaScript", total(js), 435],
  ["CSS", total(files.filter((file) => file.name.endsWith(".css"))), 14],
];

let failed = false;
for (const [label, kb, max] of budgets) {
  const ok = kb <= max;
  failed ||= !ok;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: ${kb.toFixed(1)} KB of ${max} KB`);
}
if (failed) process.exit(1);
