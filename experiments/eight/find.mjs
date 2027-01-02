// node find.mjs <ms for each broken app> <file for the result> [which third] [app]: does the player see that a broken app is different?
import { createRequire } from "node:module"; import { readFileSync, readdirSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { serve, words } from "./play/serve.mjs";
import { work } from "./mutants.mjs";
const { chromium } = createRequire("/")("playwright"), E = work, dir = process.env.APPS ?? "apps", time = +process.argv[2] || 5000, file = process.argv[3], part = process.argv[4], only = process.argv[5], seed = +process.env.SEED || 1;
const list = JSON.parse(readFileSync(join(E, dir, process.env.LIST ?? "list.json"), "utf8")).filter((x, i) => (!part || i % 3 === +part) && (!only || x.app === only));
const s = await serve(join(E, dir), join(import.meta.dirname, "play")), b = await chromium.launch(), got = {}, meant = !!process.env.MEANT, expected = {}; let p; const fresh = async () => { await p?.close(); p = await b.newPage(); await p.goto(s.url + "/play/index.html"); await p.waitForFunction(() => window.ready && window.apis); };
for (const [i, x] of list.entries()) {
  if (i % 15 === 0) await fresh();
  const src = join(E, dir, x.app, "src"), w = words(readdirSync(src).filter((f) => f.endsWith(".ts")).map((f) => readFileSync(join(src, f), "utf8")));
  const places = [0, x.n].map((n) => JSON.parse(readFileSync(join(E, dir, x.app, String(n), "places.json"), "utf8"))), here = places[1].map((p, i) => [p, i]).filter(([p]) => p[0] === x.file && p[2] <= x.at && p[3] > x.at).sort(([a], [b]) => a[3] - a[2] - (b[3] - b[2]))[0]?.[1];
  const ask = (n, more) => Promise.race([p.evaluate((o) => differences({ ...o, api: apis[o.app] }).then((r) => ({ ...r, lines: undefined })), { app: x.app, branches: places.map((p) => p.length), pages: [`/${x.app}/0/`, `/${x.app}/${n}/`], words: w, seed, tidy: false, ...more }).catch((e) => ({ found: [], died: e.message.slice(0, 200) })), new Promise((ok) => setTimeout(ok, time + 60000, { found: [], died: "no answer" }))]);
  // With a change that is meant: what it alone makes different does not count
  if (meant && !expected[x.app]) expected[x.app] = (await ask("r", { time: 12000, most: 40 })).found.flatMap((f) => f.keys);
  const r = await ask(x.n, { time, watch: here == null ? [] : [here], most: meant ? 12 : 1 }); if (meant) (r.all = r.found.length), (r.found = r.found.filter((f) => f.keys.some((k) => !expected[x.app].includes(k))));
  if (r.died) await fresh();
  const f = r.found[0], ran = (side) => { const inside = places[side].map((p, i) => [p, i]).filter(([p]) => p[0] === x.file && p[2] <= x.at && p[3] > x.at).sort(([a], [b]) => a[3] - a[2] - (b[3] - b[2]))[0]; return !inside || r.ran?.[side].includes(inside[1]); }, reached = ran(0); got[`${x.app}/${x.n}`] = { ...r, ran: undefined, reached, file: x.file, line: x.line, what: x.what, was: x.was, now: x.now }; writeFileSync(join(E, file), JSON.stringify(got));
  console.log(x.app, x.n, f ? `seen after ${f.took} ms, ${f.steps.length} steps` : r.died ?? `NOT seen in ${r.steps} steps${reached ? "" : ", the line NEVER RAN"}`, "|", x.file + ":" + x.line, x.what, "|", x.was.replace(/\s+/g, " ").slice(0, 60));
}
await b.close(); s.close(); console.log("end");
