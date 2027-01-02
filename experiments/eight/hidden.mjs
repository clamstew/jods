// The handwritten tests of bench/agents on each broken app. Result: hidden.json { "app/n": [passed, failed, [titles], seconds] }
import { spawn } from "node:child_process"; import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs"; import { join, dirname } from "node:path"; import { createRequire } from "node:module"; import { execFileSync } from "node:child_process";
import { root, work } from "./mutants.mjs";
const E = work, set = process.env.APPS ?? "apps", T = join(root, "bench/agents/tests"), list = JSON.parse(readFileSync(join(E, set, "list.json"), "utf8"));
const pw = dirname(createRequire("/").resolve("playwright/package.json")); const file = join(E, `hidden-${set}.json`), got = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
const cfg = join(E, "no-retries.config.js"); writeFileSync(cfg, `const c = require(${JSON.stringify(join(T, "playwright.config.js"))}); module.exports = { ...c, retries: 0, maxFailures: 1, expect: { timeout: 2500 } };`);
const apps = [...new Set(list.map((x) => x.app))], jobs = [...apps.map((app) => [app, 0]), ...list.map((x) => [x.app, x.n])].filter(([a, n]) => !got[`${a}/${n}`]);
async function one([app, n]) {
  const task = app.replace("-followup", ""), tmp = join(E, "tmp", `${app}-${n}`), t = Date.now(); mkdirSync(tmp, { recursive: true });
  await new Promise((done) => { const p = spawn(process.execPath, [join(pw, "cli.js"), "test", "--trace", "off", "--config", cfg], { stdio: "ignore", env: { ...process.env, APP_DIST: join(E, set, app, String(n)), APP_SPECS: app === task ? task : `${task},${app}`, APP_OUTPUT: join(tmp, "o"), APP_REPORT: join(tmp, "r.json"), APP_CONSOLE: join(tmp, "c.txt"), APP_WORKERS: "1", NODE_PATH: dirname(pw) } }); const k = setTimeout(() => p.kill(), 150000); p.on("exit", () => (clearTimeout(k), done())); });
  let r; try { const tests = JSON.parse(readFileSync(join(tmp, "r.json"), "utf8")).suites.flatMap(function w(s) { return [...(s.specs ?? []), ...(s.suites ?? []).flatMap(w)]; }); const ran = tests.filter((x) => x.tests[0].results[0] && x.tests[0].results[0].status !== "skipped"); r = [ran.filter((x) => x.ok).length, ran.filter((x) => !x.ok).length, ran.filter((x) => !x.ok).map((x) => x.title), Math.round((Date.now() - t) / 1000)]; } catch (e) { r = [0, -1, [String(e).slice(0, 80)], 0]; }
  got[`${app}/${n}`] = r; writeFileSync(file, JSON.stringify(got)); console.log(app, n, r[0], "ok", r[1], "wrong", r[3] + "s", r[2][0] ?? "");
}
await Promise.all([1, 2, 3].map(async () => { for (let j; (j = jobs.shift()); ) await one(j); })); console.log("end");
