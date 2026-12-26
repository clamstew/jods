// score.mjs [id ...]: builds each app, runs the hidden tests, counts lines and tokens of src without comments.
import { execFileSync, spawn } from "node:child_process"; import { createRequire } from "node:module"; import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"; import { dirname, join } from "node:path"; import { gzipSync } from "node:zlib";
const here = import.meta.dirname, main = join(here, "../main"), agents = join(main, "bench/agents"), ts = createRequire(join(main, "package.json"))("typescript");
const playwright = dirname(createRequire(import.meta.url).resolve("playwright/package.json", { paths: [execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim()] }));
const bare = (file) => { const text = readFileSync(file, "utf8"), src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true), cuts = []; const visit = (n) => { for (const r of ts.getLeadingCommentRanges(text, n.pos) || []) cuts.push([r.pos, r.end]); if (!ts.isTemplateHead(n) && !ts.isTemplateMiddle(n)) for (const r of ts.getTrailingCommentRanges(text, n.end) || []) cuts.push([r.pos, r.end]); n.getChildren(src).forEach(visit); }; visit(src); let out = text; for (const [a, b] of [...new Map(cuts.map((c) => [c[0], c])).values()].sort((x, y) => y[0] - x[0])) out = out.slice(0, a) + out.slice(b); return out; };
const only = process.argv.slice(2), runs = JSON.parse(readFileSync(join(here, "runs2.json"), "utf8")), file = join(here, "scores2.json"), scores = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
for (const { id, task, version, folder } of runs) {
  if (only.length && !only.includes(id)) continue;
  const files = readdirSync(join(folder, "src"), { recursive: true }).filter((f) => /\.ts$/.test(f)), code = files.map((f) => bare(join(folder, "src", f))).join("\n").split("\n").map((l) => l.trim()).filter(Boolean);
  const r = { task, version, lines: code.length, tokens: code.join("\n").match(/\w+|[^\w\s]/g).length };
  try { execFileSync("npm", ["run", "-s", "check"], { cwd: folder }); r.types = true; } catch { r.types = false; }
  execFileSync("npm", ["run", "-s", "build"], { cwd: folder, stdio: "ignore" }); const assets = join(folder, "dist/assets"); r.js = readdirSync(assets).filter((f) => f.endsWith(".js")).reduce((n, f) => n + gzipSync(readFileSync(join(assets, f)), { level: 9 }).length, 0);
  const out = mkdtempSync("/tmp/blind-"), report = join(out, "report.json");
  await new Promise((done) => spawn(process.execPath, [join(playwright, "cli.js"), "test", "--trace", "off", "--config", join(agents, "tests/playwright.config.js")], { stdio: "ignore", env: { ...process.env, NODE_PATH: dirname(playwright), PWTEST_CACHE_DIR: join(out, "c"), APP_DIST: join(folder, "dist"), APP_SPECS: task, APP_REPORT: report, APP_CONSOLE: join(out, "console"), APP_OUTPUT: join(out, "o"), APP_WORKERS: "2" } }).on("close", done));
  const all = []; const walk = (s) => { all.push(...(s.specs ?? [])); (s.suites ?? []).forEach(walk); }; JSON.parse(readFileSync(report, "utf8")).suites.forEach(walk);
  r.passed = all.filter((x) => x.ok).length; r.total = all.length; r.failed = all.filter((x) => !x.ok).map((x) => x.title + ": " + (x.tests[0].results.at(-1)?.error?.message ?? "").replace(/\u001b\[\d+m/g, "").split("\n").slice(0, 4).join(" ").slice(0, 260));
  rmSync(out, { recursive: true, force: true }); const now = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {}; now[id] = r; writeFileSync(file, JSON.stringify(now, null, 1));
  console.log(id, task, version, `${r.passed}/${r.total}`, r.lines, "lines", r.tokens, "tokens", r.js, "B", r.types ? "" : "TYPE ERRORS", r.failed.map((f) => "\n    " + f).join(""));
}
