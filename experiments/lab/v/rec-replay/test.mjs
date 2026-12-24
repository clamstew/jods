import { execFileSync } from "node:child_process"; import { createRequire } from "node:module"; import { readFileSync, rmSync, writeFileSync } from "node:fs"; import { join } from "node:path";
import { copy, here, must, rng, size } from "../../records-kit.mjs"; import { play, record, shrink, toTest } from "./replay.js"; import { open } from "./page.mjs";
const dir = join(here, "v/rec-replay"), out = join(dir, ".app.mjs"), file = join(dir, "generated.test.mjs"), src = join(here, "../../src"), { build } = createRequire((process.env.LAB_MODULES || "/tmp/jods-bench") + "/package.json")("esbuild");
await build({ entryPoints: [join(dir, "app.src.mjs")], bundle: true, format: "esm", outfile: out, logLevel: "error", define: { "process.env.NODE_ENV": '"production"' }, plugins: [{ name: "j", setup(b) { b.onResolve({ filter: /^jods(\/.*)?$/ }, (a) => ({ path: join(src, a.path === "jods" ? "index.ts" : a.path.slice(5) + "/index.ts") })); } }] });
const doc = open(), { start, json } = await import(out), wait = () => new Promise((d) => setTimeout(d, 1)); let reports = 0, same = 0, before = 0, after = 0, plays = 0, smallest;
doc.defaultView.addEventListener("error", (e) => e.preventDefault());
for (let seed = 1; seed <= 40; seed++) { // a user who clicks around, and a server that sends things in between
  const r = rng(seed), root = doc.body.appendChild(doc.createElement("div")), s = start(root, { text: "", next: 4, selected: 0, note: "", rows: [1, 2, 3].map((id) => ({ id, label: "row " + id })) }); await wait();
  const rec = record(root, () => copy(json(s)));
  for (let i = 0; i < 60 && !rec.report.error; i++) {
    if (!r(6)) { if (r(2)) s.note = "n" + i; else s.rows.push({ id: 100 + i, label: "from the server" }); }
    else { const all = [...root.querySelectorAll("a, button, input")], el = all[r(all.length)]; if (el.localName === "input") { el.value = "t" + i; el.dispatchEvent(new doc.defaultView.Event("input", { bubbles: true })); } else el.click(); }
    await wait(); }
  const report = JSON.parse(JSON.stringify(rec.stop())); root.remove(); if (!report.error) continue;
  reports++; if ((await play(doc, start, report)) === report.error) same++; else continue;
  const small = await shrink(doc, start, report); before += report.steps.length; after += small.steps.length; plays += small.plays; if (!smallest) smallest = [report, small];
}
console.log(`40 sessions, ${reports} ended in an error, ${same} of them fail the same way again. Steps: ${(before / same).toFixed(1)} -> ${(after / same).toFixed(1)}, ${Math.round(plays / same)} plays each`);
const [report, small] = smallest; writeFileSync(file, toTest(small, "./.app.mjs", "./page.mjs").replace("./.app.mjs", out)); const text = readFileSync(file, "utf8"); console.log("report", JSON.stringify(report).length, "B ->", JSON.stringify(small).length, "B. The test file:\n\n" + text.replace(out, "./app.mjs"));
const run = () => { try { execFileSync(process.execPath, ["--test", file], { encoding: "utf8" }); return "passes"; } catch (e) { return "fails: " + (String(e.stdout).match(/(Expected|no error|Cannot read)[^\n]*/) || [e.message])[0]; } };
const bad = run(); writeFileSync(out, readFileSync(out, "utf8").replace(/if \(s\d*\.selected\)/, (m) => m.replace("(", "(root && ").replace(/s(\d*)\.selected/, "s$1.rows.some((q) => q.id === s$1.selected)"))); const good = run();
console.log("run on the app:", bad, "| after the fix:", good); must(bad.startsWith("fails") && good === "passes", "generated test"); rmSync(out); rmSync(file);
console.log("size: record only", await size(`export { record } from "./v/rec-replay/replay.js"`), "all", await size(`export * from "./v/rec-replay/replay.js"`));
