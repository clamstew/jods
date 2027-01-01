import { store, onUpdate, flush, json, rng, computed, history, batch } from "./lib.mjs";
import { canon, makeOp, fresh, flags, RAW } from "./ops.mjs";
console.warn = () => {};
const SEEDS = +process.argv[2] || 2000, FROM = +process.argv[3] || 0, mode = process.argv[4] || "plain";
const opt = { plain: { roots: 1, clean: 1 }, frozen: { roots: 1, frozen: 1, clean: 1 }, special: { roots: 1, special: 1, clean: 1 }, nest: { roots: 3, nest: 1, clean: 1 } }[mode];
const tr = (f, R) => { try { f(R); } catch {} };
// content without sharing, without order of keys
const content = (v, sort = true) => { const seen = new Set(); const go = (v) => { if (typeof v === "function") return "fn"; if (typeof v !== "object" || !v) return Object.is(v, -0) ? "-0" : typeof v === "string" ? JSON.stringify(v) : String(v); v = RAW(v); if (v instanceof Date) return "D" + +v; if (v instanceof Map) return "M" + [...v]; if (v instanceof Set) return "S"; if (v instanceof RegExp || ArrayBuffer.isView(v)) return String(v); if (seen.has(v)) return "#"; seen.add(v); let out; if (Array.isArray(v)) out = "[" + Array.from(v, go).join() + "]"; else { let k = Object.keys(v); if (sort) k.sort(); out = "{" + k.map((x) => x + ":" + go(v[x])) + "}"; } seen.delete(v); return out; }; return go(v); };
let lost = 0; let steps = 0, bad = 0, undos = 0, diffLen = 0; const t0 = Date.now(); const errs = []; console.error = (e) => errs.push(e?.stack ?? e);
function run(seed, plan, quiet) { // plan: ops per turn, or undefined to make them
  const r = rng(seed), log = []; const S = [store(fresh()), store(fresh(1)), store(fresh(2))].slice(0, opt.roots);
  const two = r() < 0.3; const h = history(S[0], { maxEntries: 1000 }), h2 = two ? history(S[0], { maxEntries: 1000 }) : 0;
  const inside = () => { const has = [1, 0, 0], seen = new Set(), go = (v) => { if (typeof v !== "object" || !v) return; v = RAW(v); if (seen.has(v)) return; seen.add(v); for (const i of [1, 2]) if (RAW(S[i]) === v) has[i] = 1; for (const k of Object.keys(v)) go(v[k]); }; go(S[0]); return has; }; let snaps = [content(S[0])], at = 0; const turns = [];
  for (let i = 0; i < 14; i++) {
    const t = []; for (let n = 1 + r.i(3); n--; ) { const op = makeOp(r, opt); t.push(op); log.push(op.s); steps++; flags.thaw = false; const out = opt.nest ? inside() : 0; const was = out && out.map((x) => x || content(S[out.indexOf(x)])); const b4 = out && [1, 2].map((i) => content(S[i])); tr(op.f, S); if (out && [1, 2].some((i) => !out[i] && content(S[i]) !== b4[i - 1])) { lost++; return; } if (content(S[0]).length > 3000) return; }
    flush(); log.push("|"); turns.push(t);
    const now = content(S[0]);
    if (now.length > 2500) break;
    if (h.currentIndex > at) { snaps.length = at + 1; snaps.push(now); at++; if (h.currentIndex !== at) { console.log(seed, "index", h.currentIndex, at); bad++; break; } }
    else { if (now !== snaps[at]) { diffLen++; if (!quiet) console.log(`seed ${seed} NO STEP though changed: ${log.slice(-6).join(" ; ")}\n ${snaps[at]}\n ${now}`), bad++; } snaps[at] = now; }
    // go around
    if (r() < 0.5) { for (let q = 1 + r.i(5); q--; ) { const to = r.i(at + 1 + (h.length - at)), how = r.i(3); const before = at;
      const H = how === 2 && h2 ? h : h;
      if (how === 0) { h.undo(); } else if (how === 1) { h.redo(); } else h.travelTo(to);
      at = h.currentIndex; undos++; log.push(["undo", "redo", "travel " + to][how]);
      if (how === 0 && before > 0 && at !== before - 1) { diffLen++; if (diffLen < 4) console.log(seed, "undo went", before, at, log.join(";")); }
      if (how === 2 && at !== to) { diffLen++; }
      const c = content(S[0]);
      if (c !== snaps[at]) { bad++; if (!quiet) console.log(`seed ${seed} WRONG at ${at}/${h.length} after ${log.join(" ; ").slice(-900)}\n  has   ${c.slice(0,700)}\n  right ${snaps[at].slice(0,700)}`); return; } } }
  }
}
for (let seed = FROM; seed < FROM + SEEDS && bad < 5; seed++) run(seed);
console.log(mode, { steps, lost, undos, bad, diffLen, errs: errs.length, e: errs[0], ms: Date.now() - t0 });
