// The hidden tests of seven other apps, with and without the plugin: more.mjs [app]...
import { execFileSync, spawnSync } from "node:child_process"; import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import { createRequire } from "node:module"; import { dirname, join } from "node:path"; import { gzipSync } from "node:zlib";
import jods from "./plugin/index.mjs"; import { root } from "./plugin/templates.mjs";
const yard = join(root, "../yard"), agents = join(root, "bench/agents"), { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
const playwright = dirname(createRequire(import.meta.url).resolve("playwright/package.json", { paths: [execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim()] }));
const apps = process.argv.slice(2).length ? process.argv.slice(2) : ["expenses", "pocket", "orders-followup", "timers-followup", "prices", "sketch", "packing-followup"];
const bundles = [], work = mkdtempSync(join(import.meta.dirname, "tmp-more-"));
for (const app of apps) cpSync(join(agents, "solutions/jods", app), join(work, app), { recursive: true });
if (apps.includes("prices")) cpSync(join(agents, "tasks/prices/files/data"), join(work, "data"), { recursive: true });
for (const app of apps) for (const [way, o] of Object.entries({ none: { templates: false, state: false }, state: {}, "code-state": { templates: "code" } })) {
  let r; const js = (await build({ entryPoints: [join(work, app, "main.ts")], bundle: true, minify: true, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], nodePaths: ["/tmp/jods-bench/node_modules"], legalComments: "none", plugins: [jods({ ...o, seen: (x) => (r = x) })] })).outputFiles[0].text;
  bundles.push({ app, way, js, plain: r?.plain, compiled: r?.compiled });
}
rmSync(work, { recursive: true, force: true });
for (const { app, way, js, plain, compiled } of bundles) {
  const out = mkdtempSync("/tmp/yard-compiler/more-"), dist = join(out, "dist"), report = join(out, "report.json"); mkdirSync(dist); writeFileSync(join(dist, "main.js"), js);
  writeFileSync(join(dist, "index.html"), '<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>App</title></head><body><div id="app"></div><script type="module" src="/main.js"></script></body></html>');
  const t = spawnSync("flock", [join(yard, process.pid % 2 ? "tests3.lock" : "tests2.lock"), process.execPath, join(playwright, "cli.js"), "test", "--trace", "off", "--config", join(agents, "tests/playwright.config.js")], { encoding: "utf8", maxBuffer: Infinity, env: { ...process.env, NODE_PATH: dirname(playwright), PWTEST_CACHE_DIR: join(out, "c"), APP_DIST: dist, APP_SPECS: app, APP_REPORT: report, APP_CONSOLE: join(out, "console"), APP_OUTPUT: join(out, "o"), APP_WORKERS: "2" } });
  const all = [], walk = (s) => { all.push(...(s.specs ?? [])); (s.suites ?? []).forEach(walk); };
  if (existsSync(report)) JSON.parse(readFileSync(report, "utf8")).suites.forEach(walk); else console.log((t.stdout + t.stderr).slice(-300));
  console.log(app.padEnd(18), way.padEnd(11), `${all.filter((x) => x.ok).length}/${all.length}`, `${gzipSync(js, { level: 9 }).length} B`, compiled ? (plain ? "templates, state" : "templates, keeps the Proxy") : "", all.filter((x) => !x.ok).map((x) => "\n     " + x.title).join(""));
  rmSync(out, { recursive: true, force: true });
}
