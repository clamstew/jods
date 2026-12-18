#!/usr/bin/env node
/** Quick { store } size-limit measure after pnpm build:js */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const r = spawnSync("pnpm", ["exec", "size-limit", "--json"], {
  encoding: "utf8",
  cwd: new URL("..", import.meta.url).pathname,
});
if (r.status !== 0) {
  console.error(r.stderr || r.stdout);
  process.exit(r.status || 1);
}
const j = JSON.parse(r.stdout);
const out = {};
for (const x of j) out[x.name] = x.size;
console.log(JSON.stringify(out, null, 2));
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(out, null, 2));
