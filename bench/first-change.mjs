#!/usr/bin/env node
// The first change on a page that was just opened: 1,000 rows, then ONE change, and a new page for each sample.
//   node bench/first-change.mjs [rounds]
// Run it on a machine that does nothing else. It writes bench/first-change.json.
// Without Google Chrome, set CHROME to the path of a Chromium.
import { writeFileSync } from "node:fs";
import { cpus, release } from "node:os";
import { join } from "node:path";
import { install } from "./packages.mjs";
import { versions as pages } from "./page/rows.mjs";
import { runPages } from "./page/run.mjs";

/** In the page: draws the rows, waits, and returns the milliseconds from the change until the browser has placed everything. */
async function firstChange(kind) {
  const app = window.app;
  const words = ["acorn", "nut", "leaf", "pond", "duck", "hoodie", "branch"];
  const task = () => new Promise((done) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = done; port2.postMessage(0); });
  const table = () => document.querySelector("table, .table");
  const text = () => [...table().children].map((tr) => tr.children[1].textContent);
  app.set(Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, label: `${words[(i + 1) % 7]} ${i + 1}` })));
  // Nobody clicks at once: the page is on the screen, and the browser has nothing left to do.
  await new Promise((done) => setTimeout(done, 200));
  const old = text();
  await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
  const from = performance.now();
  if (kind === "edit") app.edit(500);
  else if (kind === "tenth") app.tenth();
  else app.select(500);
  await task(); // by then each of these libraries has drawn
  void document.body.offsetHeight; // the browser also places everything
  const took = performance.now() - from;
  const now = text(), on = document.querySelectorAll(".on");
  const changed = (i) => (kind === "edit" ? i === 499 : kind === "tenth" && i % 10 === 0);
  if (now.length !== 1000 || now.some((label, i) => label !== old[i] + (changed(i) ? "!" : ""))) throw new Error(`wrong page after ${kind}`);
  if (kind === "select" ? on.length !== 1 || on[0] !== table().children[499] : on.length) throw new Error(`wrong row selected after ${kind}`);
  return { [kind]: took };
}

const rounds = Number(process.argv[2]) || 15;
const versions = install();
pages["jods, again"] = pages.jods; // the same twice, to see how much is chance
const page = Object.fromEntries(Object.keys(pages).map((name) => [name, {}]));
let chrome;
for (const kind of ["edit", "tenth", "select"]) {
  console.log(`First change: ${kind}, ${rounds} rounds`);
  const run = await runPages(rounds, Object.keys(pages), firstChange, kind);
  chrome = run.chrome;
  for (const name in page) Object.assign(page[name], run.results[name]);
}
writeFileSync(
  join(import.meta.dirname, "first-change.json"),
  JSON.stringify({ date: new Date().toISOString().slice(0, 10), machine: { cpu: `${cpus()[0].model}, ${cpus().length} cores`, system: `${process.platform} ${release()}`, node: process.version, chrome }, rounds, versions, page }, null, 2) + "\n"
);
console.table(Object.fromEntries(Object.entries(page).map(([name, tests]) => [name, Object.fromEntries(Object.entries(tests).map(([test, { ms, from, to }]) => [test, `${ms} (${from}-${to})`]))])));
