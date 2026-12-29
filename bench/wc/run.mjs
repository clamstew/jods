#!/usr/bin/env node
// The same counter and the same todo app in each Web Components library: does it work, how big is it, how many lines, how fast?
//   node bench/wc/run.mjs [rounds] [--jods 6.1.0 | --jods .] [--only jods,lit] [--write]
// --write puts the row for this version of jods into bench/wc-history.json. Without Google Chrome, set CHROME to the path of a Chromium.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, platform, release } from "node:os";
import { join } from "node:path";
import { apps, build, has, install, jods, libraries, need } from "./build.mjs";

const value = (name) => process.argv[process.argv.indexOf(name) + 1];
const rounds = Number(process.argv[2]) || 15;
const only = process.argv.includes("--only") ? value("--only").split(",") : Object.keys(libraries);
const versions = install(jods());
const median = (all) => [...all].sort((a, b) => a - b)[all.length >> 1];
const round = (n, digits = 2) => Math.round(n * 10 ** digits) / 10 ** digits;

/** In the page, before the app: helpers that look into shadow roots too. */
const helpers = () => {
  const inside = (name) => { const el = document.querySelector(name); return el.shadowRoot || el; };
  const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done))));
  const rows = () => [...inside("todo-app").querySelectorAll("li")];
  const todos = (count) => Array.from({ length: count }, (_, i) => ({ id: "id" + (i + 1), text: "todo " + (i + 1), done: false }));
  window.at = { inside, frames, rows, todos, left: () => parseInt(inside("todo-count").textContent) };
};

/** The test that each todo app has to pass. Returns what is wrong, and if a row stays the same element when one above it goes. */
async function test(page) {
  const wrong = [];
  const is = async (what, expected, shown = ["one", "two", "three"]) => {
    await page.evaluate(() => at.frames());
    const now = await page.evaluate(() => ({ left: at.left(), rows: at.rows().map((li) => [li.querySelector("span").textContent.trim(), li.querySelector("input").checked, li.className.includes("done")]), on: [...at.inside("todo-app").querySelectorAll("nav .on")].map((b) => b.textContent.trim()).join(), field: at.inside("todo-app").querySelector("form input").value }));
    const right = { left: expected.left, rows: shown.map((text) => [text, expected.done.includes(text), expected.done.includes(text)]), on: expected.filter || "all", field: "" };
    if (JSON.stringify(now) !== JSON.stringify(right)) wrong.push(`${what}: ${JSON.stringify(now)}, not ${JSON.stringify(right)}`);
  };
  const field = page.locator("todo-app form input");
  const row = (text) => page.locator("todo-app li", { hasText: text });
  const show = (name) => page.locator("todo-app nav button", { hasText: name }).click();
  await is("at first", { left: 0, done: [] }, []);
  await field.fill("one"); await page.locator("todo-app form button").click();
  await field.fill("  two "); await field.press("Enter");
  await field.fill("three"); await field.press("Enter");
  await is("three are added", { left: 3, done: [] });
  await field.fill("   "); await field.press("Enter");
  await is("an empty one is not", { left: 3, done: [] });
  await row("two").locator("input").click();
  await is("two is done", { left: 2, done: ["two"] });
  await show("active"); await is("active ones", { left: 2, done: ["two"], filter: "active" }, ["one", "three"]);
  await row("one").locator("input").click();
  await is("one is done, and leaves the active ones", { left: 1, done: ["one", "two"], filter: "active" }, ["three"]);
  await show("done"); await is("done ones", { left: 1, done: ["one", "two"], filter: "done" }, ["one", "two"]);
  await row("one").locator("input").click();
  await is("one is not done after all", { left: 2, done: ["two"], filter: "done" }, ["two"]);
  await show("all"); await is("all again", { left: 2, done: ["two"] });
  const three = await page.evaluateHandle(() => at.rows()[2]);
  await row("one").locator("button").click();
  await is("one is removed", { left: 1, done: ["two"] }, ["two", "three"]);
  const keeps = await page.evaluate((three) => at.rows()[1] === three, three);
  await page.evaluate(() => app.toggleAll());
  await is("the other way around", { left: 1, done: ["three"] }, ["two", "three"]);
  await page.evaluate(() => app.load(at.todos(1000)));
  await page.evaluate(() => at.frames());
  // Loaded once more, as from a server: the same ids, other texts
  await page.evaluate(() => app.load(at.todos(3).map((todo, i) => ({ ...todo, text: ["one", "two", "three"][i] }))));
  await is("loaded again with the same ids", { left: 3, done: [] });
  await row("two").locator("input").click();
  await is("two is done, after it was loaded again", { left: 2, done: ["two"] });
  await row("two").locator("button").click();
  await is("two is removed, after it was loaded again", { left: 2, done: [] }, ["one", "three"]);
  await page.evaluate(() => app.load(at.todos(1000)));
  await page.evaluate(() => at.frames());
  if (await page.evaluate(() => at.left() !== 1000 || at.rows().length !== 1000 || at.rows()[999].querySelector("span").textContent.trim() !== "todo 1000")) wrong.push("1,000 are loaded");
  return { wrong, keeps };
}

/**
 * Milliseconds that the main thread of the browser is busy with one change: scripts, styles, layout and painting. Some libraries draw at once, others
 * wait for the next picture. The waiting does not count here, only the work. What an empty change takes is taken off.
 */
async function speed(page) {
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable", { timeDomain: "timeTicks" });
  const busy = async () => (await session.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration").value * 1000;
  const time = async (change, i) => {
    await page.evaluate(() => at.frames());
    const from = await busy();
    await page.evaluate(`(async () => { (${change})(${i}); await at.frames(); })()`);
    return (await busy()) - from;
  };
  const run = async (name, before, change, right) => {
    const all = [];
    for (let i = 0; i < 8; i++) {
      await page.evaluate(`(async () => { (${before})(${i}); await at.frames(); })()`);
      const took = await time(change, i);
      if (i > 2) all.push(took); // the first three warm up
      if (!(await page.evaluate(`(${right})(${i})`))) throw new Error(`wrong page after ${name}`);
    }
    return median(all);
  };
  const full = () => { if (at.rows().length !== 1000) app.load(at.todos(1000)); };
  const nothing = await run("nothing", full, () => {}, () => at.rows().length === 1000);
  const result = {
    create_1k_ms: await run("create", () => app.load([]), () => app.load(at.todos(1000)), () => at.left() === 1000 && at.rows().length === 1000),
    update_1k_ms: await run("update all", full, () => app.toggleAll(), (i) => at.left() === (i % 2 ? 1000 : 0) && at.rows()[999].querySelector("input").checked === !(i % 2)),
    update_1_ms: await run("update one", () => app.load(at.todos(1000)), (i) => at.rows()[500 + i].querySelector("input").click(), (i) => at.left() === 999 && at.rows()[500 + i].className.includes("done")),
    remove_1_ms: await run("remove one", () => app.load(at.todos(1000)), (i) => at.rows()[500 + i].querySelector("button").click(), (i) => at.rows().length === 999 && at.rows()[500 + i].querySelector("span").textContent.trim() === `todo ${502 + i}`),
  };
  return Object.fromEntries(Object.entries(result).map(([name, ms]) => [name, Math.max(0, ms - nothing)]));
}

const { chromium } = need("playwright-core");
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
/**
 * A new page with one app. No styles: those of a page do not reach into a shadow root, so not every library would have the same to draw.
 * The address is localhost, because `crypto.randomUUID()` wants a safe page.
 */
async function open(app, code) {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  page.on("pageerror", (error) => { page.failed ??= error.message; });
  const html = `<!doctype html><meta charset="utf-8">${app === "counter" ? "<my-counter></my-counter>" : "<todo-count></todo-count><todo-app></todo-app>"}<script type="module">import * as app from "/app.js"; window.app = app;</script>`;
  await page.route("http://localhost/**", (route) => route.fulfill(route.request().url().endsWith("/app.js") ? { contentType: "text/javascript", body: code } : { contentType: "text/html", body: html }));
  await page.addInitScript(helpers);
  await page.goto("http://localhost/");
  await page.locator(app === "counter" ? "my-counter button" : "todo-app form").waitFor();
  return page;
}

const result = {};
for (const library of only) {
  const one = (result[library] = { size_gzip_b: {}, loc: {}, times: {}, wrong: [], keeps_rows: null });
  for (const app of apps) {
    if (!has(library, app)) { one.size_gzip_b[app] = one.loc[app] = null; continue; }
    const { code, size, loc } = await build(library, app);
    one.size_gzip_b[app] = size; one.loc[app] = loc; one[app] = code;
    const page = await open(app, code);
    if (app === "todos") {
      const { wrong, keeps } = await test(page).catch((error) => ({ wrong: [error.message.split("\n").slice(0, 3).join(" ")] }));
      one.wrong.push(...wrong); one.keeps_rows = keeps ?? null;
    } else {
      for (let i = 0; i < 3; i++) await page.locator("my-counter button").click();
      await page.evaluate(() => at.frames());
      const text = (await page.locator("my-counter button").textContent()).trim();
      if (text !== "3") one.wrong.push(`the counter shows ${text} after three clicks`);
    }
    if (page.failed) one.wrong.push(`${app}: ${page.failed}`);
    await page.close();
  }
  console.log(library.padEnd(20), one.wrong.length ? "WRONG\n   " + one.wrong.join("\n   ") : `works. ${JSON.stringify(one.size_gzip_b)} bytes, ${JSON.stringify(one.loc)} lines, a row stays the same element: ${one.keeps_rows}`);
}

// jods runs twice. A difference as small as between these two says nothing
const good = only.filter((library) => !result[library].wrong.length);
const names = good.includes("jods") ? [...good, "jods, again"] : good;
if (names.includes("jods, again")) result["jods, again"] = { times: {} };
const measured = process.argv[2] === "0" ? 0 : rounds;
for (let i = 0; i < measured; i++) {
  for (let j = 0; j < names.length; j++) {
    const name = names[(j + i * 3) % names.length]; // each round in another order, each app in a new page
    const page = await open("todos", (result[name].todos ??= result.jods?.todos));
    const times = await speed(page).catch(async (error) => { throw new Error(`${name}: ${error.message}, ${await page.evaluate(() => `${at.left()} left, ${at.rows().length} rows`)}. ${page.failed ?? ""}`); });
    for (const [what, ms] of Object.entries(times)) (result[name].times[what] ??= []).push(ms);
    if (page.failed) throw new Error(`${name}: ${page.failed}`);
    await page.close();
  }
  console.log(`round ${i + 1} of ${measured}`);
}
const chrome = browser.version();
await browser.close();

const stat = (all) => (all ? { median: round(median(all)), from: round(Math.min(...all)), to: round(Math.max(...all)) } : null);
if (measured) console.table(Object.fromEntries(names.map((name) => [name, Object.fromEntries(Object.entries(result[name].times).map(([what, all]) => { const { median, from, to } = stat(all); return [what, `${median} (${from}–${to})`]; }))])));

if (process.argv.includes("--write")) {
  const file = join(import.meta.dirname, "../wc-history.json");
  const history = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { schema_version: 1, fixtures: { counter: "One button and a count. Click increments.", app: "A small todo app: add, toggle, remove, filter, and a count shared by two elements." }, releases: [] };
  const again = result["jods, again"];
  const row = {
    jods_version: versions.jods,
    measured_at: new Date().toISOString().slice(0, 19) + "Z",
    tools: { node: process.version, esbuild: versions.esbuild, gzip: "zlib level 9", browser: `chromium ${chrome}` },
    env: { os: `${platform()} ${release()}`, cpu: `${cpus()[0].model}, ${cpus().length} cores`, cpu_throttle: 1, headless: true, runs: measured, stat: "median" },
    ...(again && { control: Object.fromEntries(Object.entries(again.times).map(([what, all]) => [what, stat(all)])) }),
    libraries: only.map((library) => {
      const { name, from, entry, shares, store, not = {} } = libraries[library], one = result[library];
      return {
        name, version: versions[from], entry, includes_store: store, shares,
        size_gzip_b: { counter: one.size_gzip_b.counter, app: one.size_gzip_b.todos }, loc: { counter: one.loc.counter, app: one.loc.todos }, keeps_rows: one.keeps_rows,
        runtime: measured && !one.wrong.length ? Object.fromEntries(Object.entries(one.times).map(([what, all]) => [what, stat(all)])) : null,
        not_measured: [...Object.entries(not).map(([app, reason]) => ({ field: app, reason })), ...(one.wrong.length ? [{ field: "runtime", reason: `does not pass the test: ${one.wrong[0]}` }] : measured ? [] : [{ field: "runtime", reason: "run without rounds" }])],
      };
    }),
  };
  history.releases = [...history.releases.filter((release) => release.jods_version !== row.jods_version), row].sort((a, b) => a.jods_version.localeCompare(b.jods_version, "en", { numeric: true }));
  writeFileSync(file, JSON.stringify(history, null, 2) + "\n");
  try { execFileSync(process.execPath, [need.resolve("prettier/bin/prettier.cjs"), "--write", file], { stdio: "ignore" }); } catch { /* only the look */ }
}
