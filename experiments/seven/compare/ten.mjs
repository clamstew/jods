// node ten.mjs [folder of a jods package] ["sizes"]: the ten small apps of bench/agents/solutions/jods, unchanged.
// Their hidden tests in Chromium, and gzip of all JavaScript of a page. Default: this repo after `pnpm build`.
// With 6.2.1: npm pack jods@6.2.1, unpack it, and give its folder `package`. Needs Playwright (a global one is found too).
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
const root = resolve(import.meta.dirname, "../../.."), agents = join(root, "bench/agents"), solutions = join(agents, "solutions/jods");
const [jods = root, only] = process.argv.slice(2);
const { build } = createRequire(createRequire(root + "/package.json").resolve("vite"))("esbuild");
const { exports } = JSON.parse(readFileSync(join(jods, "package.json"), "utf8"));
// Every import path of that package, with its production file.
const alias = Object.fromEntries(Object.entries(exports).flatMap(([path, to]) => {
  const file = [to].flatMap(function find(x) { return typeof x === "string" ? x : (x.production ?? x.import ?? x.default) && find(x.production ?? x.import ?? x.default); })[0];
  return file?.endsWith(".js") && !path.includes("*") ? [["jods" + path.slice(1), resolve(jods, file)]] : [];
}).sort(([a], [b]) => b.length - a.length));
const playwright = only !== "sizes" && dirname(createRequire(import.meta.url).resolve("playwright/package.json", { paths: [root, execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim()] }));
let bytes = 0, right = 0, all = 0;
for (const app of readdirSync(solutions)) {
  const out = mkdtempSync(join(tmpdir(), "ten-")), dist = join(out, "dist"), src = join(out, "src"), report = join(out, "report.json"), task = app.replace("-followup", "");
  mkdirSync(dist);
  // As in the benchmark: the files of the task, and the app in src/.
  for (const [from, to] of [[join(agents, "templates/shared/src"), src], [join(agents, "tasks", task, "files"), out], [join(solutions, app), src]]) if (existsSync(from)) cpSync(from, to, { recursive: true });
  await build({ entryPoints: [join(src, "main.ts")], outfile: join(dist, "main.js"), alias, bundle: true, minify: true, format: "esm", target: "es2022", define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" }, conditions: ["production"], logLevel: "error" });
  if (existsSync(join(src, "style.css"))) cpSync(join(src, "style.css"), join(dist, "style.css"));
  const css = ["main.css", "style.css"].filter((file) => existsSync(join(dist, file)));
  writeFileSync(join(dist, "index.html"), `<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>App</title>${css.map((file) => `<link rel="stylesheet" href="/${file}">`).join("")}</head><body><div id="app"></div><script type="module" src="/main.js"></script></body></html>`);
  const size = gzipSync(readFileSync(join(dist, "main.js")), { level: 9 }).length;
  bytes += size;
  let said = "";
  if (playwright) {
    const specs = app === task ? task : `${task},${app}`;
    const { stdout, stderr } = spawnSync(process.execPath, [join(playwright, "cli.js"), "test", "--trace", "off", "--config", join(agents, "tests/playwright.config.js")], { encoding: "utf8", maxBuffer: Infinity, env: { ...process.env, NODE_PATH: dirname(playwright), PWTEST_CACHE_DIR: join(out, "cache"), APP_DIST: dist, APP_SPECS: specs, APP_REPORT: report, APP_CONSOLE: join(out, "console"), APP_OUTPUT: join(out, "output") } });
    if (!existsSync(report)) throw new Error(stdout + stderr);
    const tests = JSON.parse(readFileSync(report, "utf8")).suites.flatMap(function walk(s) { return [...(s.specs ?? []), ...(s.suites ?? []).flatMap(walk)]; });
    const good = tests.filter((test) => test.ok).length;
    right += good; all += tests.length;
    said = `${good} of ${tests.length}${tests.filter((test) => !test.ok).map((test) => `\n  WRONG ${test.title}`).join("")}`;
  }
  console.log(app.padEnd(18), String(size).padStart(6), "B ", said);
  rmSync(out, { recursive: true, force: true });
}
console.log("together".padEnd(18), String(bytes).padStart(6), "B ", playwright ? `${right} of ${all}` : "");
