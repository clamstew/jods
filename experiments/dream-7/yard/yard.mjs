// The same yardstick for each idea.   node yard.mjs <prototype folder> [apps|rows|all] [rounds]
// yard.json: { "name", "alias": { "import name": "./file" }, "plugin": "./esbuild-plugin.mjs" (default export: () => plugin) , "main": "main.ts" }
// apps/<packing|orders|timers|counter>/: main.ts (or .js, .tsx) and optional index.html (default: <div id="app"> and the script).
// apps/rows/main.*: sets window.app = { set, edit, tenth, select, swap, remove, add, reverse }, see README.md
import { execFileSync, spawnSync } from "node:child_process"; import { createRequire } from "node:module";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path"; import { gzipSync } from "node:zlib"; import { pathToFileURL } from "node:url";
const here = import.meta.dirname, main = join(here, "../main"), agents = join(main, "bench/agents");
const [folder, what = "all", roundsText] = process.argv.slice(2), proto = resolve(folder);
const conf = JSON.parse(readFileSync(join(proto, "yard.json"), "utf8"));
const need = createRequire("/tmp/jods-bench/package.json"), { build } = need("esbuild");
const ts = createRequire(join(main, "package.json"))("typescript");
const playwright = dirname(createRequire(import.meta.url).resolve("playwright/package.json", { paths: [execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim()] }));
const alias = Object.fromEntries(Object.entries(conf.alias || {}).map(([k, v]) => [k, resolve(proto, v)]));
const plugins = conf.plugin ? [(await import(pathToFileURL(resolve(proto, conf.plugin)))).default()] : [];
const files = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
const bundle = async (entry, extra = {}) => (await build({ entryPoints: [entry], bundle: true, minify: true, format: "esm", target: "es2022", write: false, define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], alias, plugins, nodePaths: ["/tmp/jods-bench/node_modules"], legalComments: "none", ...(conf.jsx ? { jsx: "automatic", jsxImportSource: conf.jsx } : {}), loader: { ".html": "text" }, ...extra })).outputFiles[0].text;
const gz = (t) => gzipSync(t, { level: 9 }).length;
const entryOf = (d) => ["main.ts", "main.tsx", "main.js"].map((f) => join(d, f)).find(existsSync);
/** Lines and tokens of what the author of the app wrote: no comments, no blank lines, no imports counted apart. */
const bare = (file) => {
  const text = readFileSync(file, "utf8");
  if (/\.html$/.test(file)) return text.replace(/<!--[^]*?-->/g, "").replace(/^\s*\/\/.*$/gm, "");
  if (!/\.[cm]?[jt]sx?$/.test(file)) return "";
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /x$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS), cuts = [];
  const visit = (n) => { for (const r of ts.getLeadingCommentRanges(text, n.pos) || []) if (!ts.isJsxText(n)) cuts.push([r.pos, r.end]); for (const r of ts.getTrailingCommentRanges(text, n.end) || []) if (!ts.isJsxText(n) && !ts.isTemplateHead(n) && !ts.isTemplateMiddle(n)) cuts.push([r.pos, r.end]); n.getChildren(src).forEach(visit); };
  visit(src); let out = text; for (const [a, b] of [...new Map(cuts.map((c) => [c[0], c])).values()].sort((x, y) => y[0] - x[0])) out = out.slice(0, a) + out.slice(b); return out;
};
const count = (d) => { let lines = 0, tokens = 0, chars = 0; for (const f of files(d)) { const l = bare(f).split("\n").map((x) => x.trim()).filter(Boolean); lines += l.length; tokens += l.join("\n").match(/\w+|[^\w\s]/g)?.length ?? 0; chars += l.join("\n").length; } return { lines, tokens, chars }; };
const result = { name: conf.name, date: new Date().toISOString(), apps: {} };
const wait = (cmd, args, o, lock = "browser.lock") => spawnSync("flock", [join(here, lock), cmd, ...args], { encoding: "utf8", maxBuffer: Infinity, ...o });
if (what !== "rows") for (const app of ["counter", "packing", "orders", "timers"]) {
  const d = join(proto, "apps", app); if (!existsSync(d)) continue;
  const out = mkdtempSync("/tmp/yard-"), dist = join(out, "dist"); mkdirSync(dist); const r = (result.apps[app] = count(d));
  try {
    const entry = entryOf(d), html = join(d, "index.html"); let js = "";
    if (entry) writeFileSync(join(dist, "main.js"), (js = await bundle(entry)));
    let page = existsSync(html) ? readFileSync(html, "utf8") : `<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>App</title></head><body><div id="app"></div></body></html>`;
    if (entry && !page.includes("main.js")) page = page.replace(/<\/body>/, '<script type="module" src="/main.js"></script></body>');
    writeFileSync(join(dist, "index.html"), page); r.jsGzip = js ? gz(js) : 0; r.htmlGzip = existsSync(html) ? gz(page) : 0;
    if (app !== "counter") {
      const report = join(out, "report.json");
      const t = wait(process.execPath, [join(playwright, "cli.js"), "test", "--trace", "off", "--config", join(agents, "tests/playwright.config.js")], { env: { ...process.env, NODE_PATH: dirname(playwright), PWTEST_CACHE_DIR: join(out, "c"), APP_DIST: dist, APP_SPECS: app, APP_REPORT: report, APP_CONSOLE: join(out, "console"), APP_OUTPUT: join(out, "o"), APP_WORKERS: "2" } }, process.pid % 2 ? "tests3.lock" : "tests2.lock");
      const all = []; const walk = (s) => { for (const x of s.specs ?? []) all.push(x); (s.suites ?? []).forEach(walk); };
      if (!existsSync(report)) r.error = (t.stdout + t.stderr).slice(-400); else JSON.parse(readFileSync(report, "utf8")).suites.forEach(walk);
      r.passed = all.filter((x) => x.ok).length; r.total = all.length;
      r.failed = all.filter((x) => !x.ok).map((x) => x.title + ": " + (x.tests[0].results.at(-1)?.error?.message ?? "").replace(/\u001b\[\d+m/g, "").split("\n").slice(0, 3).join(" ").slice(0, 160));
      if (existsSync(join(out, "console"))) r.console = [...new Set(readFileSync(join(out, "console"), "utf8").trim().split("\n").map((l) => JSON.parse(l).text))].slice(0, 5);
    }
  } catch (e) { r.error = String(e.message).slice(0, 600); }
  rmSync(out, { recursive: true, force: true });
}
if (what !== "apps" && existsSync(join(proto, "apps/rows"))) {
  const file = join(mkdtempSync("/tmp/yard-rows-"), "rows.js"); writeFileSync(file, await bundle(entryOf(join(proto, "apps/rows"))));
  const html = join(proto, "apps/rows/index.html");
  const t = wait(process.execPath, [join(here, "rows.mjs"), String(roundsText || 9), file, ...(existsSync(html) ? [html] : [])], {}); 
  try { result.rows = JSON.parse(t.stdout.trim().split("\n").at(-1)); } catch { result.rowsError = (t.stdout + t.stderr).slice(-600); }
}
for (const [a, r] of Object.entries(result.apps)) console.log(`${a.padEnd(8)} ${r.total != null ? `${r.passed}/${r.total} tests` : ""}  ${r.lines} lines  ${r.tokens} tokens  js ${r.jsGzip ?? "?"} B${r.htmlGzip ? ` + html ${r.htmlGzip} B` : ""}${r.error ? "  ERROR " + r.error : ""}${r.failed?.length ? "\n   failed: " + r.failed.join("\n           ") : ""}${r.console?.length ? "\n   console: " + r.console.join(" | ").slice(0, 300) : ""}`);
const sum = (k) => ["packing", "orders", "timers"].reduce((n, a) => n + (result.apps[a]?.[k] ?? NaN), 0);
if (what !== "rows") console.log(`three apps: ${sum("passed")}/51 tests, ${sum("lines")} lines, ${sum("tokens")} tokens, ${sum("jsGzip")} B of JavaScript`);
if (result.rows) { const { ms, control } = result.rows, k = Object.keys(ms); console.log("rows, ms".padEnd(22) + k.map((x) => x.padStart(8)).join("") + "   memory kB\n" + conf.name.slice(0, 21).padEnd(22) + k.map((x) => ms[x].toFixed(1).padStart(8)).join("") + String(result.rows.kB).padStart(9) + "\n" + "Preact, same run".padEnd(22) + k.map((x) => control.ms[x].toFixed(1).padStart(8)).join("") + String(control.kB).padStart(9) + "\n" + "jods main, same run".padEnd(22) + k.map((x) => result.rows.jods.ms[x].toFixed(1).padStart(8)).join("") + String(result.rows.jods.kB).padStart(9)); }
if (result.rowsError) console.log("rows ERROR", result.rowsError);
writeFileSync(join(proto, `result-${what}.json`), JSON.stringify(result, null, 1));
