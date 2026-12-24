// node lab.mjs size|check|time|all <variant,...> [ops]. See README.md
import { gzipSync } from "node:zlib"; import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module"; import { execFileSync } from "node:child_process";
process.env.TMPDIR = "/tmp";
const here = dirname(fileURLToPath(import.meta.url)), src = join(here, "../../src"), mods = process.env.LAB_MODULES || "/tmp/jods-bench", need = createRequire(join(mods, "package.json"));
const { build } = need("esbuild"), { chromium } = need("playwright-core"), { versions } = await import("../../bench/page/rows.mjs");
const base = { preact: "Preact", "preact-memo": "Preact, memo rows", "preact-signals": "Preact with signals", lit: "Lit", hand: "By hand", "jods-row-elements": "jods, an element per row" };
const [cmd, names = "", extra] = process.argv.slice(2), list = names === "all" ? readdirSync(join(here, "v")) : names.split(",");
const bundle = async (v, app, opt = {}) => {
  const dir = join(here, "v", v), own = join(dir, app + ".js"), root = existsSync(join(dir, "src")) ? join(dir, "src") : src, extraPlugin = join(dir, "plugin.mjs");
  const plugins = [...(existsSync(extraPlugin) ? [(await import(extraPlugin)).default] : []), { name: "lab", setup(b) {
    b.onResolve({ filter: /^lib$/ }, () => ({ path: join(dir, "lib.js") }));
    b.onResolve({ filter: /^jods(\/.*)?$/ }, (a) => ({ path: join(root, a.path === "jods" ? "index.ts" : a.path.slice(5) + "/index.ts") }));
  } }];
  const mangle = existsSync(join(dir, "mangle")) ? { mangleProps: new RegExp(readFileSync(join(dir, "mangle"), "utf8").trim()) } : {};
  const entry = existsSync(own) ? own : join(here, "apps", app + ".js");
  const o = await build({ ...(base[v] ? { stdin: { contents: versions[base[v]], resolveDir: mods } } : { entryPoints: [entry] }), nodePaths: [join(mods, "node_modules")],
    bundle: true, minify: true, format: "esm", target: "es2022", write: false, logLevel: "error", define: { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" }, plugins, ...mangle, ...opt });
  return o.outputFiles[0].text;
};
const page = async (b, js) => {
  const p = await b.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.stack));
  // These headers give the page an exact clock.
  await p.route("http://localhost:9/**", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>", headers: { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" } }));
  await p.goto("http://localhost:9/"); await p.addScriptTag({ type: "module", content: js }); return p;
};
process.on("SIGTERM", () => process.exit(1)); // playwright then stops its browser
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 2];
const launch = () => chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--js-flags=--expose-gc"] });
const ready = (p, fn) => p.waitForFunction(fn, null, { timeout: 5000 }).catch(() => { throw new Error("did not start: " + p.errs[0]); });
if (cmd === "size" || cmd === "all") for (const v of list) { const js = await bundle(v, "table"); console.log(v.padEnd(26), String(gzipSync(js, { level: 9 }).length).padStart(6), "B gzip"); if (process.env.OUT) writeFileSync(process.env.OUT, js); }
if (cmd === "check" || cmd === "all") {
  const b = await launch(), oracle = readFileSync(join(here, "apps/oracle.js"), "utf8");
  for (const v of list) { if (base[v]) continue; try {
    const p = await page(b, await bundle(v, "board", { minify: !!process.env.MIN })); await p.addScriptTag({ type: "module", content: oracle }); await ready(p, () => window.check && window.board);
    const r = await p.evaluate(([n, s]) => check(n, s), [+(process.env.PROGRAMS || 250), 25]); if (p.errs.length) r.ok = false, r.errors = p.errs.slice(0, 2);
    console.log(v.padEnd(26), r.ok ? "correct" + (r.fresh ? `, but rows lost their nodes ${r.fresh} times` : "") : "WRONG " + JSON.stringify(r, null, 1)); await p.close();
  } catch (e) { console.log(v.padEnd(26), "FAILED", e.message.slice(0, 900)); } }
  await b.close();
}
if ((cmd === "time" || cmd === "all") && !process.env.LAB_LOCKED)
  execFileSync("flock", [process.env.LAB_LOCK || "/tmp/claude-0/s/136392346579/scratchpad/day/bench.lock", process.execPath, fileURLToPath(import.meta.url), "time", names, ...(extra ? [extra] : [])], { stdio: "inherit", env: { ...process.env, LAB_LOCKED: "1" } });
else if (cmd === "time") {
  const ops = (extra || "draw,add,edit,tenth,select,swap,remove,reverse").split(","), js = []; for (const v of list) js.push(await bundle(v, "table"));
  const b = await launch(), all = {}, rounds = +(process.env.ROUNDS || 6);
  for (let r = 0; r < rounds; r++) {
    const order = list.map((_, i) => (i + r) % list.length); if (r % 2) order.reverse();
    for (const v of order) {
      const p = await page(b, js[v]); await ready(p, () => window.app);
      const cdp = await p.context().newCDPSession(p), res = {};
      // The time the page's thread was really running, so other programs on this machine matter less.
      await cdp.send("Performance.enable", { timeDomain: "threadTicks" });
      const cpu = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "ScriptDuration").value * 1000;
      await p.evaluate(() => {
        // Only microtasks, so the browser does not draw in the middle.
        window.tick = async () => { for (let i = 0; i < 20; i++) await null; }; let next = 1e5;
        window.make = (n, from = (next += n)) => Array.from({ length: n }, (_, i) => ({ id: from + i, label: "nut " + (from + i) }));
        window.app.none = () => {};
      });
      for (const op of ["none", ...ops]) {
        const big = op === "draw" || op === "add", t = [], n = big || op === "reverse" ? 1 : 10;
        for (let i = 0; i < (n > 1 ? 4 : 6); i++) {
          await p.evaluate(async ([op, big]) => { app.set(op === "draw" ? [] : make(1000, 1)); await tick(); window.rows = big && make(1000); window.was = document.body.innerHTML; gc(); }, [op, big]);
          const from = await cpu();
          await p.evaluate(async ([op, n, i]) => { for (let k = 0; k < n; k++) { app[op === "draw" ? "set" : op](window.rows || 200 + i * 10 + k * 7); await tick(); } }, [op, n, i]);
          t.push(((await cpu()) - from) / n);
          if (op !== "none" && n === 1 && (await p.evaluate(() => document.body.innerHTML === was))) throw new Error(op + " drew nothing");
        }
        res[op] = Math.max(0, med(t) - (res.none || 0) * (n === 1 ? 10 : 1));
      }
      delete res.none;
      for (const k in res) (all[k] ??= list.map(() => []))[v].push(res[k]);
      await p.close();
    }
  }
  await b.close();
  console.log("ms of CPU, script only".padEnd(26), ops.map((o) => o.padStart(8)).join(""));
  list.forEach((v, i) => console.log(v.padEnd(26), ops.map((o) => med(all[o][i]).toFixed(2).padStart(8)).join("")));
}
// node lab.mjs rows <variant,...> [shape,...]: apps/rows-fuzz.js, PROGRAMS each
if (cmd === "rows") { const b = await launch(); for (const v of list) { const p = await page(b, await bundle(v, "rows-fuzz", { minify: false })); await ready(p, () => window.fuzz); const bad = []; const all = extra ? extra.split(",") : await p.evaluate(() => shapes);
  for (const shape of all) { const r = await p.evaluate(([n, c]) => fuzz(n, c, 25), [shape, +(process.env.PROGRAMS || 40)]); if (!r.ok) bad.push(shape), console.log(v, shape, JSON.stringify(r, null, 1)); }
  console.log(v.padEnd(26), all.length - bad.length + " of " + all.length + " ways to write a list are right" + (bad.length ? "; wrong: " + bad : "")); } await b.close(); }
