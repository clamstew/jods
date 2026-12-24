// node record-fuzz.mjs <src> [programs]: undo and redo to every step against saved JSON; a second store that gets every change
import { createRequire } from "node:module"; import { join } from "node:path"; import { writeFileSync, mkdtempSync } from "node:fs"; import { tmpdir } from "node:os";
const { build } = createRequire(join(process.env.LAB_MODULES || "/tmp/jods-bench", "package.json"))("esbuild"), src = process.argv[2], N = +process.argv[3] || 2000, out = join(mkdtempSync(join(tmpdir(), "rf-")), "lib.mjs");
writeFileSync(out, (await build({ stdin: { contents: `export { store } from "./core/store/index.ts"; export { batch } from "./batch/index.ts"; export { history, sync } from "./record/index.ts";`, resolveDir: src }, bundle: true, format: "esm", write: false, define: { "process.env.NODE_ENV": '"production"' } })).outputFiles[0].text);
const { store, batch, history, sync } = await import(out), J = (s) => JSON.stringify(s, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v)); let bad = 0;
for (let seed = 1; seed <= N && bad < 5; seed++) {
  let x = seed * 7919; const rnd = (n) => ((x = (x * 1103515245 + 12345) & 0x7fffffff) >> 8) % n, make = () => ({ a: 0, user: { name: "n", deep: { v: 1 } }, rows: [{ id: 1, n: 1, tags: ["x"] }, { id: 2, n: 2, tags: [] }] });
  const s = store(make()), t = store(make()), A = new EventTarget(), B = new EventTarget(); A.send = (data) => B.dispatchEvent(Object.assign(new Event("message"), { data })); B.send = (data) => A.dispatchEvent(Object.assign(new Event("message"), { data })); sync(s, A); sync(t, B);
  const h = history(s, { limit: 1000 }), states = [J(s)], log = [];
  const write = (s) => { const k = rnd(16), v = rnd(5); log.push(k + "," + v); [() => (s.a = v), () => s.user && (s.user.name = "n" + v), () => s.user?.deep && (s.user.deep.v = v), () => (s.user = v ? { name: "m" + v, deep: { v } } : undefined), () => s.rows.push({ id: rnd(9), n: v, tags: [] }), () => s.rows.pop(), () => s.rows[0] && (s.rows[0].n = v), () => (s.rows = s.rows.filter((r) => r.n !== v)),
    () => s.rows.reverse(), () => (s.x = v), () => delete s.x, () => s.rows.sort((p, q) => p.n - q.n), () => s.rows[1]?.tags.push(v), () => s.user && delete s.user.deep, () => s.rows.splice(rnd(3), rnd(2), { id: 7, n: v, tags: [v] }), () => (s.rows = s.rows.map((r) => (r.n === v ? { ...r, n: v + 1 } : r)))][k](); };
  for (let step = 0; step < 20; step++) {
    const r = rnd(10), before = h.index;
    if (r === 0) h.undo(); else if (r === 1) h.redo(); else if (r === 2) h.go(rnd(states.length));
    else { r === 3 ? batch(s, () => { write(s); write(s); write(s); }) : write(s); if (h.index !== before) (states.length = before + 1), states.push(J(s)); }
    if (J(s) !== states[h.index]) { bad++; console.log("undo", seed, step, r, log.slice(-4).join(" "), J(s), states[h.index]); break; }
    if (J(t) !== J(s)) { bad++; console.log("sync", seed, step, r, log.slice(-4).join(" "), "\n", J(s), "\n", J(t)); break; }
    if (rnd(4) === 0) { const keep = h.index; write(t); if (J(t) !== J(s)) { bad++; console.log("sync back", seed, step, log.at(-1), "\n", J(t), "\n", J(s)); break; } if (h.index !== keep) (states.length = keep + 1), states.push(J(s)); }
  }
}
console.log(src, N, "programs,", bad ? "WRONG" : "correct");
