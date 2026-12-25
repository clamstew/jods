#!/usr/bin/env node
// Compares jods from npm with other libraries and with older versions of itself:
//   node bench/run.mjs [rounds]
//   node bench/run.mjs [rounds] --next   only the page: this repository's build next to 4.9.1, writes bench/next.json
// Run it on a machine that does nothing else. It writes bench/results.json.
// Without Google Chrome, set CHROME to the path of a Chromium.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { cpus, release } from "node:os";
import { join } from "node:path";
import { install, median, next } from "./packages.mjs";
import { runPages } from "./page/run.mjs";

const rounds = Number(process.argv[2]) || 7;
const here = import.meta.dirname;
const versions = install();
const libraries = next ? [] : ["jods", "jods-4.10", "jods-4.0", "jods-3.4", "valtio", "zustand", "signals"];

const all = Object.fromEntries(libraries.map((name) => [name, {}]));
for (let round = 0; round < (next ? 0 : rounds); round++) {
  console.log(`Store, round ${round + 1} of ${rounds}`);
  // Each round in another order, each library in its own process.
  for (let i = 0; i < libraries.length; i++) {
    const name = libraries[(i + round) % libraries.length];
    const out = execFileSync(process.execPath, [join(here, "store.mjs"), name], { encoding: "utf8", env: { ...process.env, NODE_ENV: "production" } });
    for (const [test, speed] of Object.entries(JSON.parse(out.trim().split("\n").at(-1)))) (all[name][test] ??= []).push(speed);
  }
}
const store = Object.fromEntries(
  libraries.map((name) => [name, Object.fromEntries(Object.entries(all[name]).map(([test, speeds]) => [test, { perSecond: Math.round(median(speeds)), from: Math.round(Math.min(...speeds)), to: Math.round(Math.max(...speeds)) }]))])
);
console.log(`Page, ${rounds} rounds`);
const started = Date.now();
const { chrome, bytes, kilobytes, results: page } = await runPages(rounds);
console.log(`${Math.round((Date.now() - started) / 1000)} seconds`);

const round1 = (key, value) => (typeof value === "number" && !Number.isInteger(value) ? Math.round(value * 100) / 100 : value);
writeFileSync(
  join(here, next ? "next.json" : "results.json"),
  JSON.stringify({ date: new Date().toISOString().slice(0, 10), machine: { cpu: `${cpus()[0].model}, ${cpus().length} cores`, system: `${process.platform} ${release()}`, node: process.version, chrome }, rounds, versions, ...(!next && { store }), page, pageBytes: bytes, pageMemory: kilobytes }, round1, 2) + "\n"
);
const table = (results, value) => console.table(Object.fromEntries(Object.entries(results).map(([name, tests]) => [name, Object.fromEntries(Object.entries(tests).map(([test, result]) => [test, result[value]]))])));
if (!next) table(store, "perSecond");
table(page, "ms");
console.table(Object.fromEntries(Object.keys(page).map((name) => [name, { "page, bytes": bytes[name], "1,000 rows, kB of JavaScript": kilobytes[name].script, "kB of elements": kilobytes[name].elements }])));
