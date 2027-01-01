import { shrink } from "./shrink.mjs";
import { store, onUpdate, flush, json, rng, computed } from "./lib.mjs";
import { canon, makeOp, fresh, flags, objects } from "./ops.mjs";
import { reactive, effect, stop, computed as vcomputed } from "@vue/reactivity";
console.warn = () => {};
const SEEDS = +process.argv[2] || 2000, FROM = +process.argv[3] || 0, mode = process.argv[4] || "plain";
const opt = { plain: { roots: 1 }, define: { roots: 1, define: 1 }, frozen: { roots: 1, frozen: 1 }, special: { roots: 1, special: 1 }, two: { roots: 2 }, nest: { roots: 3, nest: 1 }, calc: { roots: 1, calc: 2 }, pool: { roots: 1, pool: 1, noAlias: 1, only: ["set", "setI", "inc", "del", "push", "pop", "splice", "reverse", "sort", "query"] } }[mode];
const safe = (v) => { try { const s = JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) && Object.getPrototypeOf(x) && Object.getPrototypeOf(x) !== Object.prototype ? "X" : x)); return s; } catch { return "cyc"; } };
function makeReader(r, depth = 0, w = r.i(opt.roots)) {
  const x = r(), q = r.i(13), k = r.pick(["a", "b", "c", "list", "list2", "id", "0", "1", "length", "toString"]);
  const get = (R) => { const all = objects(R[w], 12); return all[Math.floor(x * all.length)]; };
  // fixed paths read less than get(), which reads the whole tree
  const path = r.pick([["b"], ["list", 0], ["list", 1], ["list"], ["list2"], ["list", 2, "b"], ["list", 0, "n"], []]);
  const at = (R) => path.reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), R[w]);
  const P = path.join(".");
  const O = (f) => (R) => { const o = at(R); return o && typeof o === "object" && !(o instanceof Date || o instanceof Map || o instanceof Set || o instanceof RegExp || ArrayBuffer.isView(o)) ? f(o) : typeof o; };
  const L = (f) => (R) => { const o = at(R); return Array.isArray(o) ? f(o) : typeof o; };
  const fs = [
    [O((o) => safe(o[k])), `json ${P}.${k}`], [O((o) => String(k in o)), `${k} in ${P}`], [O((o) => Object.keys(o).join()), `keys ${P}`],
    [L((l) => l.map((x) => (typeof x?.id === 'object' ? 'o' : x?.id)).join()), `ids ${P}`], [L((l) => String(l.length)), `len ${P}`], [L((l) => String(l.filter((x) => x?.id > 1).length)), `count ${P}`],
    [O((o) => String(Object.hasOwn(o, k))), `hasOwn ${P}.${k}`], [(R) => safe(R[w]), "JSON all"], [(R) => String(objects(R[w]).length), "walk"],
    [O((o) => { let s = ""; for (const k in o) s += k + (typeof o[k] === "object" ? "o" : String(o[k])); return s; }), `forin ${P}`],
    [L((l) => { let s = ""; for (const x of l) s += typeof x + typeof x?.b?.id; return s; }), `forof ${P}`],
    [O((o) => typeof o[k] + (typeof o[k] === "object" ? "" : o[k])), `read ${P}.${k}`],
    [L((l) => String(l.indexOf(l[1])) + l.includes(3)), `indexOf ${P}`],
  ];
  const [f, s] = fs[q];
  if (depth < 1 && r() < 0.3) { const [g, t] = makeReader(r, 1, w), [h, u] = makeReader(r, 1, w); return [(R) => (f(R) > "b" ? g(R) : h(R)) , `(${s}) > b ? ${t} : ${u}`, w]; }
  return [f, s, w];
}
let turns; let steps = 0, bad = 0, runsJ = 0, runsV = 0, checks = 0, over = new Map(), under = 0; const t0 = Date.now();
const tr = (f, R) => { try { return [0, f(R)]; } catch (e) { return [1]; } };
for (let seed = FROM; seed < FROM + SEEDS && bad < 6; seed++) {
  const r = rng(seed), log = []; turns = [];
  const M = [fresh(), fresh(1), fresh(2)].slice(0, opt.roots), S = [store(fresh()), store(fresh(1)), store(fresh(2))].slice(0, opt.roots), V = [reactive(fresh()), reactive(fresh(1)), reactive(fresh(2))].slice(0, opt.roots);
  const readers = Array.from({ length: 6 }, () => { const [f, s, w] = makeReader(r), x = { f, s, w, last: 0, runs: 0, v: 0, vlast: 0 };
    const mode = r.i(3);
    if (mode === 0) x.off = onUpdate(S[w], () => { x.runs++; x.last = f(S); });
    else { const c = mode === 1 ? computed(() => f(S)) : computed(() => { const q = computed(() => f(S)); return "" + q(); }); x.off = onUpdate(S[w], () => { x.runs++; x.last = mode === 1 ? c() : c(); }); x.s = "computed " + x.s; if (mode === 2) x.last = x.last + ""; x.str = mode === 2; }
    const q = mode === 0 ? f : (() => { const c = vcomputed(() => f(V)); return () => c.value; })();
    x.e = effect(() => { x.v++; try { x.vlast = q(V); } catch { x.vlast = "err"; } }, { scheduler: () => { x.dirty = 1; } });
    x.exp = () => x.str ? "" + f(M) : f(M);
    return x; });
  const check = (w) => { for (const x of readers) { checks++; if (x.last !== x.exp()) { bad++; console.log(`\nseed ${seed} STALE after ${w}\n  reader ${x.s}\n  shows ${String(x.last).slice(0, 300)}\n  right ${String(x.exp()).slice(0, 300)}\n  log: ${log.slice(-4).join(" ; ")}`); x.comp = x.s.startsWith("computed"); shrink(turns, x, opt.roots); return 1; } } };
  if (check("start")) break;
  for (let i = 0; i < 20; i++) {
    for (const x of readers) x.r0 = x.runs, x.v0 = x.v, x.l0 = x.last;
    turns.push([]); for (let n = 1 + r.i(3); n--; ) { const op = makeOp(r, opt); turns.at(-1).push(op); log.push(op.s); steps++; flags.thaw = true; tr(op.f, M); if (!opt.pool) tr(op.f, V); flags.thaw = false; tr(op.f, S); }
    flush();
    for (const x of readers) if (x.dirty) { x.dirty = 0; x.e(); }
    if (check("step " + i)) break;
    for (const x of readers) { const j = x.runs > x.r0, v = x.v > x.v0; runsJ += j; runsV += v; if (j && !v) { const key = x.s.split(" ")[0]; if (!over.has(key)) over.set(key, [0, `${seed}: ${x.s} <- ${log.slice(-2).join(" ; ")}`]); over.get(key)[0]++; } if (!j && v && x.l0 !== x.last) under++; if (x.runs - x.r0 > 1) { over.set("twice", [(over.get("twice")?.[0] || 0) + 1, x.s]); } }
    if (canon(M).length > 2000) break;
  }
  readers.forEach((x) => { x.off(); stop(x.e); });
}
console.log(mode, { steps, checks, bad, runsJ, runsV, ms: Date.now() - t0 }); if (process.argv[5]) for (const [k, v] of over) console.log("more than vue:", k, v[0], v[1].slice(0, 260));
