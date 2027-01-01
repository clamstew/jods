// node order.mjs <dist> <dist2> [n]: stores that share nothing: who runs, in which order and how often must be the same in two builds
import { execFileSync } from "node:child_process";
const [, me, D, D2, n = 1500, child] = process.argv;
if (!child) { const [x, y] = [D, D2].map((d) => execFileSync("node", [me, d, "-", n, "1"], { maxBuffer: 1e9 }).toString().split("\n")); let bad = 0; x.forEach((l, i) => l !== y[i] && bad++ < 2 && console.log("seed", i, "\n ", l.slice(0, 400), "\n ", y[i].slice(0, 400))); console.log(x.length - 1, "programs, different:", bad); process.exit(); }
const { store, onUpdate, flush, json, computed } = await import(D + "/index.js"), { history } = await import(D + "/history.js");
let a = 0; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, int = (n) => Math.floor(rnd() * n), pick = (l) => l[int(l.length)];
console.error = () => {};
for (let seed = 0; seed < n; seed++) { a = seed; let c = 0; const row = (d = 0) => ({ id: ++c, t: "t" + c, tags: ["x" + c], sub: d < 2 && int(2) ? row(d + 1) : null }), log = [];
  const S = [0, 1, 2].map(() => store({ rows: [row(), row(), row()], sel: null, n: 0, twice: computed(function () { return this.n * 2; }) }));
  const add = (i) => { const s = pick(S), u = pick(S), k = int(9), at = int(3); const c1 = computed(() => s.rows.map((r) => r.t).join() + u.n);
    const f = [() => s.rows[at]?.t, () => json(s), () => s.rows.map((r) => r.t + r.sub?.t), () => c1(), () => {}, () => s.twice + u.n, () => { if (s.n % 3 === 1) u.n++; }, () => (json(u), s.n), () => Object.keys(s.rows[at] || {})][k];
    onUpdate(s, () => { log.push(i); f(); }); };
  for (let i = 0; i < 8; i++) add(i); const h = history(S[0]);
  for (let step = 0; step < 15; step++) { log.push("|"); for (let w = 1 + int(3); w--; ) { const s = pick(S), r = pick(s.rows), k = int(10);
      if (k === 0) s.sel = r || null; else if (k === 1) s.rows.push(row()); else if (k === 2) s.rows.splice(int(3), 1); else if (k === 3) s.rows = s.rows.filter((x) => int(5)); else if (k === 4) s.n++; else if (k === 5) s.rows.sort((a, b) => a.t < b.t ? -1 : 1); else if (r) { if (k === 6) r.t = "w" + ++c; else if (k === 7) r.sub = row(1); else if (k === 8) delete r.tags; else if (r.sub) r.sub.t = "v" + ++c; } }
    if (int(5) === 0) int(3) ? h.undo() : h.redo(); flush(); }
  log.push("=", S.map((s) => JSON.stringify(s)).join("").length, h.length, h.currentIndex); console.log(log.join("")); }
