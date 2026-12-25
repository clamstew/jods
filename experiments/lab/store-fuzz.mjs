// node store-fuzz.mjs <src folder> [programs]: random stores, computed values and subscribers. After every write each
// subscriber must have seen what a fresh read gives, and must not have run when nothing it reads is different.
import { createRequire } from "node:module"; import { join } from "node:path"; import { writeFileSync, mkdtempSync } from "node:fs"; import { tmpdir } from "node:os";
const { build } = createRequire(join(process.env.LAB_MODULES || "/tmp/jods-bench", "package.json"))("esbuild"), src = process.argv[2], N = +process.argv[3] || 2000;
const out = join(mkdtempSync(join(tmpdir(), "sf-")), "lib.mjs");
writeFileSync(out, (await build({ stdin: { contents: `export { store } from "./core/store/index.ts"; export { computed } from "./computed/index.ts"; export { batch } from "./batch/index.ts";`, resolveDir: src }, bundle: true, format: "esm", write: false, define: { "process.env.NODE_ENV": '"production"' } })).outputFiles[0].text);
const { store, computed, batch } = await import(out);
let bad = 0, extra = 0, runs = 0;
for (let seed = 1; seed <= N && bad < 5; seed++) {
  let x = seed * 7919; const rnd = (n) => ((x = (x * 1103515245 + 12345) & 0x7fffffff) >> 8) % n;
  const make = () => store({ a: 0, b: 1, on: true, user: { name: "n", deep: { v: 1 } }, rows: [{ id: 1, n: 1 }, { id: 2, n: 2 }] }), S = [make(), make()], cs = [], log = [];
  const read = [(s) => s.a, (s) => s.b, (s) => (s.on ? s.a : s.b), (s) => s.user?.name, (s) => s.user?.deep?.v, (s) => s.rows.length, (s) => s.rows.map((r) => r.id + ":" + r.n).join(), (s) => s.rows.filter((r) => r.n > 1).length,
    (s) => Object.keys(s).join(), (s) => Object.keys(s.user || {}).join(), (s) => "x" in s, (s) => s.x, (s) => s.rows.find((r) => r.id === s.a)?.n, (s) => JSON.stringify(s.rows), (s) => s.rows.at(-1)?.id];
  const expr = () => { const f = read[rnd(read.length)], s = S[rnd(2)], c = cs.length && rnd(3) === 0 && cs[rnd(cs.length)], g = read[rnd(read.length)], both = rnd(3) === 0; return () => (c ? c() + "|" : "") + f(s) + (both ? "|" + g(s) : ""); };
  for (let i = rnd(4); i--; ) { const e = expr(), short = rnd(2); cs.push(computed(() => (short ? String(e()).length : e()))); }
  const subs = []; const add = () => { const e = expr(), w = { e, runs: 0 }; w.stop = S[rnd(2)].subscribe(() => { w.seen = e(); w.runs++; }); subs.push(w); };
  for (let i = 1 + rnd(4); i--; ) add();
  const write = () => { const s = S[rnd(2)], k = rnd(17), v = rnd(4); log.push(k + "," + v);
    [() => (s.a = v), () => (s.b = v), () => (s.on = !s.on), () => s.user && (s.user.name = "n" + v), () => s.user?.deep && (s.user.deep.v = v), () => (s.user = v ? { name: "m" + v, deep: { v } } : undefined), () => s.rows.push({ id: rnd(9), n: v }), () => s.rows.pop(),
     () => s.rows[0] && (s.rows[0].n = v), () => (s.rows = s.rows.filter((r) => r.n !== v)), () => s.rows.reverse(), () => (s.x = v), () => delete s.x, () => s.rows.sort((p, q) => p.n - q.n), () => Object.assign(s, { a: v, b: v }), () => s.user && delete s.user.deep, () => (s.rows.length = Math.min(s.rows.length, v))][k](); };
  for (let step = 0; step < 25; step++) {
    if (rnd(12) === 0 && subs.length) subs.splice(rnd(subs.length), 1)[0].stop(); else if (rnd(12) === 0) add();
    const before = subs.map((w) => [w.runs, w.e()]);
    try { if (rnd(4) === 0) batch(S[0], () => { write(); write(); write(); }); else write(); } catch (e) { bad++; console.log("seed", seed, "step", step, "throws", e.stack.split("\n").slice(0, 3).join(" ")); break; }
    const wrong = subs.findIndex((w) => w.seen !== w.e());
    if (wrong >= 0) { bad++; console.log("seed", seed, "step", step, "last", log.slice(-3).join(" "), "seen", subs[wrong].seen, "now", subs[wrong].e(), String(subs[wrong].e).slice(0, 60)); break; }
    subs.forEach((w, i) => { runs += w.runs - before[i][0]; if (w.runs !== before[i][0] && w.e() === before[i][1]) extra++; });
  }
}
console.log(src, N, "programs,", bad ? "WRONG" : "correct;", runs, "runs,", extra, "of them without a different result");
