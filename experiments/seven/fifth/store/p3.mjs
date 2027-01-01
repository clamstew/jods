// json() next to a plain deep copy. What json() gave out before must never change.
import { store, flush, rng, json, onUpdate, history } from "./lib.mjs";
import { makeOp, fresh, flags, objects, RAW } from "./ops.mjs";
console.warn = () => {};
const SEEDS = +process.argv[2] || 2000, FROM = +process.argv[3] || 0, mode = process.argv[4] || "plain";
const opt = { plain: { roots: 1, clean: 1 }, pool: { roots: 1, clean: 1, pool: 1, noAlias: 1 }, calc: { roots: 1, clean: 1, calc: 1 }, nest: { roots: 3, nest: 1, clean: 1 }, special: { roots: 1, special: 1, clean: 1 } }[mode];
if (mode === "pool") { opt.only = ["set", "setI", "inc", "del", "push", "pop", "splice", "reverse", "sort", "query"]; }
const tr = (f, R) => { try { f(R); } catch {} };
// what json() should give, written as text with the sharing of objects
const plain = (v, isCopy) => { const seen = new Map(); let n = 0; const go = (v) => { if (typeof v === "function") return "fn"; if (typeof v !== "object" || !v) return Object.is(v, -0) ? "-0" : typeof v === "string" ? JSON.stringify(v) : String(v); if (v instanceof Date) return JSON.stringify(v.toJSON()); const o = v; if (seen.has(o)) return "#" + seen.get(o); seen.set(o, n++); if (v instanceof Map || v instanceof Set || v instanceof RegExp || ArrayBuffer.isView(v)) return isCopy || 1 ? "{" + Object.keys(v).map((k) => k + ":" + v[k]) + "}" : ""; if (Array.isArray(v)) return "[" + Array.from(v, (x) => go(x)).join() + "]"; return "{" + Object.keys(v).map((k) => k + ":" + go(v[k])).join() + "}"; }; return go(v); };
let steps = 0, bad = 0, checks = 0; const t0 = Date.now();
for (let seed = FROM; seed < FROM + SEEDS && bad < 4; seed++) {
  const r = rng(seed), log = []; const M = [fresh(), fresh(1), fresh(2)].slice(0, opt.roots), S = [store(fresh()), store(fresh(1)), store(fresh(2))].slice(0, opt.roots), given = []; let inSub; const sub = r() < 0.3; if (sub) onUpdate(S[0], () => { inSub = json(S[0]); });
  for (let i = 0; i < 25; i++) {
    const op = makeOp(r, opt); log.push(op.s); steps++; flags.thaw = true; tr(op.f, M); flags.thaw = false; tr(op.f, S);
    if (plain(M[0]).length > 2500) break;
    if (r() < 0.6) { const w = r.i(opt.roots), q = r(); const part = (R) => { if (q < 0.5) return R[w]; const all = objects(R[w]); return all[Math.floor(q * all.length)]; }; 
      const copy = json(part(S)), a = plain(copy, 1), b = plain(part(M)); checks++; given.push([copy, a]);
      if (a !== b) { bad++; console.log(`seed ${seed} step ${i} JSON wrong, ${log.slice(-5).join(" ; ")}\n  has   ${a.slice(0, 500)}\n  right ${b.slice(0, 500)}`); break; }
      if (RAW(copy) !== copy) { bad++; console.log("gives a proxy"); } }
    if (sub && r() < 0.3) { flush(); const a = plain(inSub), b = plain(M[0]); if (a !== b) { bad++; console.log(`seed ${seed} step ${i} JSON in subscriber wrong, ${log.slice(-3).join(" ; ")}\n  has   ${a.slice(0, 500)}\n  right ${b.slice(0, 500)}`); break; } given.push([inSub, a]); }
    const ch = given.find(([c, a]) => plain(c, 1) !== a); if (ch) { bad++; console.log(`seed ${seed} step ${i} a COPY CHANGED after ${log.slice(-3).join(" ; ")}`, ch[1].slice(0, 300), plain(ch[0]).slice(0, 300)); break; }
  }
}
console.log(mode, { steps, checks, bad, ms: Date.now() - t0 });
