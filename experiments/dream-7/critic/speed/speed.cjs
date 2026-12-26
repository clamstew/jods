// flock ../../yard/browser.lock node speed.cjs <case,case> [runs]   both libraries in one page, 5 runs, middle value
const { chromium } = require("playwright"), { buildSync } = require("/tmp/jods-bench/node_modules/esbuild"), fs = require("fs"), path = require("path"), http = require("http"), os = require("os");
const D = path.resolve(__dirname, "../.."), libs = (process.env.LIBS || "objects,base-jods").split(",");
const lib = (n, i) => { const at = path.join(D, /^full/.test(n) ? "critic" : "protos", n), a = {}; for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(at + "/yard.json")).alias)) a[k] = path.resolve(at, v);
  return buildSync({ stdin: { contents: `import { store, computed, json } from "jods"; import { JodsElement } from "jods/element"; import { html } from "jods/html"; import { history } from "jods/history"; import { batch } from "jods/batch"; import { persist } from "jods/persist/local"; (window.L ||= [])[${i}] = { store, computed, json, JodsElement, html, history, persist, batch };`, resolveDir: D }, bundle: true, minify: true, logLevel: "error", format: "iife", write: false, alias: a, define: { "process.env.NODE_ENV": '"production"' } }).outputFiles[0].text; };
const [names, runs = "5"] = process.argv.slice(2), js = libs.map(lib).join("\n") + "\n" + fs.readFileSync(__dirname + "/page.js", "utf8");
(async () => {
  const s = http.createServer((q, r) => q.url === "/main.js" ? r.setHeader("content-type", "text/javascript").end(js) : r.setHeader("content-type", "text/html").end('<!doctype html><body><div id="app"></div><script src="/main.js"></script>')).listen(0);
  const b = await chromium.launch(), all = {}; const until = Date.now() + 52000; let done = 0;
  for (let r = 0; r < +runs && Date.now() < until; r++) { const p = await b.newPage(); p.on("pageerror", (e) => console.log("ERR", e.message)); await p.goto("http://localhost:" + s.address().port);
    const got = await p.evaluate(([n, o]) => { window.order = o; return run(n); }, [names.split(","), r % 2 ? [1, 0] : [0, 1]]); const bad = await p.evaluate(() => window.bad); if (bad) console.log("save error", bad);
    for (const [c, two] of Object.entries(got)) two.forEach((x, i) => x.forEach((o) => { for (const [k, v] of Object.entries(o)) (((all[c] ||= {})[k] ||= [[], []])[i]).push(v); })); await p.close(); done++; }
  await b.close(); s.close(); const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  console.log(`${done} runs, load ${os.loadavg()[0].toFixed(0)}`); const out = {};
  for (const [c, ks] of Object.entries(all)) for (const [k, two] of Object.entries(ks)) { out[c + ": " + k] = two.map(mid); console.log(`${(c + ": " + k).padEnd(52)} ${libs[0]} ${mid(two[0]).toFixed(2).padStart(9)}   jods 5 ${mid(two[1]).toFixed(2).padStart(9)}   x${(mid(two[0]) / mid(two[1])).toFixed(1)}`); }
  fs.appendFileSync(__dirname + "/results.jsonl", JSON.stringify({ libs, date: new Date().toISOString(), runs: done, out, all }) + "\n");
})();
