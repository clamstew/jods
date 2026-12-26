// What the hidden tests and TypeScript say about each app: node measure/truth.mjs <set> [<set>...]  -> work/truth.json
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import { dirname, join } from "node:path"; import { execFileSync, spawnSync } from "node:child_process"; import { createRequire } from "node:module";
const P = join(import.meta.dirname, ".."), D = join(P, "../.."), W = join(P, "work"), agents = join(D, "main/bench/agents");
const playwright = join(execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim(), "playwright");
const ts = createRequire(join(D, "main/package.json"))("typescript"), file = join(W, "truth.json"), truth = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
const names = JSON.parse(readFileSync(join(P, "../base-jods/yard.json"), "utf8")).alias, paths = Object.fromEntries(Object.entries(names).map(([k, v]) => [k, [join(D, "main/dist", v.split("/").pop().replace(/\.js$/, ".d.ts"))]]));
const cache = new Map();
const types = (src) => {
  const options = { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ["lib.es2023.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"], skipLibCheck: true, types: [], paths, noUnusedLocals: true, noUnusedParameters: true };
  const host = ts.createCompilerHost(options), get = host.getSourceFile;
  host.getSourceFile = (f, ...a) => { if (!f.includes("/dist/") && !f.includes("typescript")) return get(f, ...a); if (!cache.has(f)) cache.set(f, get(f, ...a)); return cache.get(f); };
  const program = ts.createProgram([join(src, "main.ts")], options, host);
  return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, " ").slice(0, 160));
};
const t0 = performance.now(); let left = 0;
for (const row of JSON.parse(readFileSync(join(W, "sets.json"), "utf8"))) {
  if (!process.argv.slice(2).includes(row.set) || row.buildError || truth[row.id]) continue;
  if (performance.now() - t0 > 42000) { left++; continue; }
  const r = (truth[row.id] = {}), out = join(W, "t"); rmSync(out, { recursive: true, force: true });
  if (row.lib === "jods" && existsSync(join(row.src, "main.ts"))) r.types = types(row.src);
  const report = join(out, "report.json");
  const t = spawnSync(process.execPath, [join(playwright, "cli.js"), "test", "--trace", "off", "--config", join(agents, "tests/playwright.config.js")], { encoding: "utf8", maxBuffer: Infinity, env: { ...process.env, NODE_PATH: dirname(playwright), PWTEST_CACHE_DIR: join(W, "pw-cache"), APP_DIST: row.dist, APP_SPECS: row.task, APP_REPORT: report, APP_CONSOLE: join(out, "console"), APP_OUTPUT: join(out, "o"), APP_WORKERS: "1" } });
  const all = []; const walk = (s) => { all.push(...(s.specs ?? [])); (s.suites ?? []).forEach(walk); };
  if (existsSync(report)) JSON.parse(readFileSync(report, "utf8")).suites.forEach(walk); else r.error = (t.stdout + t.stderr).slice(-300);
  r.total = all.length; r.failed = all.filter((x) => !x.ok).map((x) => x.title);
  writeFileSync(file, JSON.stringify(truth, null, 1)); console.log(row.id, `${r.total - r.failed.length}/${r.total}`, r.types?.length ? "types: " + r.types[0] : "", r.failed.join(" | ").slice(0, 200), r.error ?? "");
}
process.exit(left ? 3 : 0);
