// The same table of 1,000 rows in a real Chrome: node bench/page/run.mjs [rounds]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { median, need } from "../packages.mjs";
import { resolveDir, versions } from "./rows.mjs";

/** In the page: does each change a few times, and returns the middle time in milliseconds. */
async function inPage() {
  const app = window.app;
  let next = 1;
  const words = ["acorn", "nut", "leaf", "pond", "duck", "hoodie", "branch"];
  const make = (count) => Array.from({ length: count }, () => ({ id: next, label: `${words[next % 7]} ${next++}` }));
  const table = () => document.querySelector("table, .table");
  const text = () => [...table().children].map((tr) => tr.children[1].textContent);
  // After all microtasks: by then each of these libraries has drawn.
  const task = () => new Promise((done) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = done; port2.postMessage(0); });
  const time = async (change) => {
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
    const from = performance.now();
    change();
    await task();
    void document.body.offsetHeight; // the browser also places everything
    return performance.now() - from;
  };
  const middle = (all) => [...all].sort((a, b) => a - b)[all.length >> 1];
  const check = (right, what) => { if (!right) throw new Error(`wrong page after ${what}`); };
  const result = {};
  const first = async (count) => { next = 1; app.set([]); await task(); app.set(make(count)); await task(); };
  const test = async (name, times, before, change, right) => {
    const all = [];
    for (let i = 0; i < times + 3; i++) {
      await before(i);
      const old = text();
      const took = await time(() => change(i));
      if (i >= 3) all.push(took); // the first three warm up
      check(right(text(), old, i), name);
    }
    result[name] = middle(all);
  };
  const same = async () => { if (table().children.length !== 1000) await first(1000); };
  await test("create", 9, async () => { app.set([]); await task(); next = 1; }, () => app.set(make(1000)), (now) => now.length === 1000 && now[999].endsWith(" 1000"));
  await first(1000);
  await test("edit", 15, same, (i) => app.edit(500 + i), (now, old, i) => now[499 + i] === old[499 + i] + "!" && now[498] === old[498]);
  await test("tenth", 9, same, () => app.tenth(), (now, old) => now[990] === old[990] + "!" && now[991] === old[991]);
  await test("select", 15, same, (i) => app.select(300 + i), (now, old, i) => { const on = document.querySelectorAll(".on"); return on.length === 1 && on[0] === table().children[299 + i]; });
  await test("swap", 9, same, () => app.swap(), (now, old) => now[1] === old[998] && now[998] === old[1] && now[2] === old[2]);
  await test("reverse", 9, same, () => app.reverse(), (now, old) => now[0] === old[999] && now[999] === old[0]);
  await test("remove", 9, () => first(1000), (i) => app.remove(400 + i), (now, old, i) => now.length === 999 && now[399 + i] === old[400 + i]);
  await test("add", 9, () => first(1000), () => app.add(make(1000)), (now) => now.length === 2000 && now[1999].endsWith(" 2000"));
  return result;
}

/** Kilobytes that 1,000 rows need after one was edited: of JavaScript, with the data, and of the browser for the elements. In a page of its own. */
async function memory(page) {
  const session = await page.context().newCDPSession(page);
  const used = async () => {
    for (let i = 0; i < 3; i++) await session.send("HeapProfiler.collectGarbage");
    const { usedSize, embedderHeapUsedSize = 0 } = await session.send("Runtime.getHeapUsage");
    return { script: usedSize / 1024, elements: embedderHeapUsedSize / 1024 };
  };
  const step = (change) => page.evaluate(async (change) => {
    if (change === "set") window.app.set(Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, label: "acorn " + (i + 1) })));
    else window.app.edit(500);
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
    if (document.querySelectorAll("button").length !== 1000) throw new Error("wrong page in the memory test");
  }, change);
  const before = await used();
  await step("set");
  await step("edit");
  const after = await used();
  return Object.fromEntries(Object.keys(after).map((k) => [k, Math.round(after[k] - before[k])]));
}

/** The first change on a new page: the browser has not optimised the code yet. */
const firstChange = (page, what) => page.evaluate(async (what) => {
  const task = () => new Promise((done) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = done; port2.postMessage(0); });
  window.app.set(Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, label: "acorn " + (i + 1) })));
  await task();
  void document.body.offsetHeight;
  await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
  const from = performance.now();
  window.app[what](500);
  await task();
  const drawn = performance.now();
  void document.body.offsetHeight;
  return { ["first " + what]: performance.now() - from, ["first " + what + ", without layout"]: drawn - from };
}, what);

export async function runPages(rounds = 5, only = Object.keys(versions)) {
  const { build } = need("esbuild");
  const { chromium } = need("playwright-core");
  const scripts = {};
  const bytes = {};
  mkdirSync(join(resolveDir, "page"), { recursive: true });
  for (const name of only) {
    const file = join(resolveDir, "page", `${name.replace(/\W+/g, "-")}.js`);
    writeFileSync(file, versions[name]);
    const { outputFiles } = await build({ entryPoints: [file], bundle: true, minify: true, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"] });
    scripts[name] = outputFiles[0].text;
    bytes[name] = gzipSync(outputFiles[0].contents, { level: 9 }).length;
  }
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
  const all = Object.fromEntries(only.map((name) => [name, {}]));
  const kilobytes = {};
  for (let round = 0; round < rounds; round++) {
    // Each round in another order, each version in a new page.
    const order = only.map((_, i) => only[(i + round * 3) % only.length]);
    for (const name of order) {
      const open = async () => {
        const page = await browser.newPage();
        page.on("pageerror", (error) => { throw new Error(`${name}: ${error.message}`); });
        await page.setContent("<!doctype html><style>.on{background:gold}.table>*{display:table-row}.table{display:table}td{padding:2px 8px}</style><body></body>");
        await page.addScriptTag({ type: "module", content: scripts[name] });
        await page.waitForFunction(() => window.app);
        return page;
      };
      const page = await open();
      const result = await page.evaluate(inPage).catch((error) => { throw new Error(`${name}: ${error.message.split("\n")[0]}`); });
      for (const [test, ms] of Object.entries(result)) (all[name][test] ??= []).push(Math.round(ms * 10) / 10);
      await page.close();
      const other = await open();
      for (const [part, kB] of Object.entries(await memory(other))) ((kilobytes[name] ??= {})[part] ??= []).push(kB);
      await other.close();
      for (const what of ["edit", "tenth", "select"]) {
        const fresh = await open();
        for (const [test, ms] of Object.entries(await firstChange(fresh, what))) (all[name][test] ??= []).push(Math.round(ms * 10) / 10);
        await fresh.close();
      }
    }
  }
  const version = browser.version();
  await browser.close();
  return { chrome: version, bytes, kilobytes: Object.fromEntries(Object.entries(kilobytes).map(([name, parts]) => [name, Object.fromEntries(Object.entries(parts).map(([part, all]) => [part, median(all)]))])), results: Object.fromEntries(only.map((name) => [name, Object.fromEntries(Object.entries(all[name]).map(([test, times]) => [test, { ms: median(times), from: Math.min(...times), to: Math.max(...times) }]))])) };
}

if (process.argv[1] === import.meta.filename) {
  const { results } = await runPages(Number(process.argv[2]) || 5, process.argv[3]?.split("|"));
  console.table(Object.fromEntries(Object.entries(results).map(([name, tests]) => [name, Object.fromEntries(Object.entries(tests).map(([test, { ms }]) => [test, ms.toFixed(1)]))])));
}
