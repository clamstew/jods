// history next to complete copies, with a shrinker
import { store, flush, rng, history } from "./lib.mjs";
import { makeOp, fresh, flags, RAW } from "./ops.mjs";
console.warn = () => {}; console.error = () => {};
const SEEDS = +process.argv[2] || 2000, FROM = +process.argv[3] || 0, mode = process.argv[4] || "plain";
export const opt = { plain: { roots: 1, clean: 1 }, frozen: { roots: 1, frozen: 1, clean: 1 }, special: { roots: 1, special: 1, clean: 1 }, nest: { roots: 3, nest: 1, clean: 1 } }[mode];
const tr = (f, R) => { try { f(R); } catch {} };
let cyc = false;
const content = (v) => { const seen = new Set(); let n = 0; const go = (v) => { if (n > 4000) { cyc = true; return "!"; } if (typeof v === "function") return "fn"; if (typeof v !== "object" || !v) return Object.is(v, -0) ? "-0" : typeof v === "string" ? JSON.stringify(v) : String(v); v = RAW(v); if (v instanceof Date) return "D" + +v; if (v instanceof Map) return "M" + [...v]; if (v instanceof Set) return "S"; if (v instanceof RegExp || ArrayBuffer.isView(v)) return String(v); if (seen.has(v)) { cyc = true; return "#"; } n++; seen.add(v); let out; if (Array.isArray(v)) out = "[" + Array.from(v, (x, i) => (i in v ? go(x) : "hole")).join() + "]"; else out = "{" + Object.keys(v).sort().map((x) => x + ":" + go(v[x])).join() + "}"; seen.delete(v); return out; }; return go(v); };
const inside = (S) => { const has = S.map((_, i) => !i), seen = new Set(), go = (v) => { if (typeof v !== "object" || !v) return; v = RAW(v); if (seen.has(v)) return; seen.add(v); S.forEach((x, i) => { if (RAW(x) === v) has[i] = true; }); for (const k of Object.keys(v)) go(v[k]); }; go(S[0]); return has; };
let steps = 0, undos = 0, off = 0;
function play(ev, count) { // gives the kind of mistake
  cyc = false; const S = [store(fresh()), store(fresh(1)), store(fresh(2))].slice(0, opt.roots), h = history(S[0], { maxEntries: 1000 }); let snaps = [content(S[0])], at = 0;
  for (const e of ev) {
    if (e.f) { const b4 = opt.nest && [inside(S), S.map(content)]; tr(e.f, S); if (count) steps++; const c = content(S[0]); if (cyc || c.length > 3000) return; if (b4 && S.some((x, i) => i && !b4[0][i] && content(x) !== b4[1][i])) return; continue; }
    if (e.s === "|") { flush(); const now = content(S[0]), was = at; at = h.currentIndex;
      if (at === was) { if (now !== snaps[at]) return { kind: "no step", was: snaps[at], now }; }
      else if (at === was + 1) { snaps.length = at; snaps.push(now); if (now === snaps[was]) { off++; if (process.env.EMPTY) return { kind: "empty step", now }; } } else return { kind: "index", at, was };
      continue; }
    const before = at; if (e.s === "undo") h.undo(); else if (e.s === "redo") h.redo(); else h.travelTo(e.to); at = h.currentIndex; if (count) undos++;
    const c = content(S[0]); if (c !== snaps[at]) return { kind: "wrong", at, has: c, right: snaps[at] };
    if (snaps.slice(0, at + 1).some((x, i) => i && x === snaps[i - 1])) continue;
    if (e.s === "undo" && before && at !== before - 1) return { kind: "jump", before, at };
    if (e.s === "redo" && before < snaps.length - 1 && at !== before + 1) return { kind: "jump redo", before, at };
  }
}
let bad = 0; const t0 = Date.now(), kinds = {};
for (let seed = FROM; seed < FROM + SEEDS; seed++) {
  const r = rng(seed); let ev = [];
  for (let i = 0; i < 14; i++) { for (let n = 1 + r.i(3); n--; ) ev.push(makeOp(r, opt)); ev.push({ s: "|" }); if (r() < 0.5) for (let q = 1 + r.i(5); q--; ) { const how = r.i(3), to = r.i(8); ev.push({ s: ["undo", "redo", "travel " + to][how], to }); } }
  let out = play(ev, 1); if (!out) continue; bad++; kinds[out.kind] = (kinds[out.kind] || 0) + 1; if (kinds[out.kind] > 2) continue;
  for (let again = 1; again; ) { again = 0; for (let i = ev.length - 1; i >= 0; i--) { const u = ev.filter((_, j) => j !== i), o = play(u); if (o && o.kind === out.kind) { ev = u; out = o; again = 1; } } }
  console.log(`seed ${seed}: ${ev.map((e) => e.s).join(" ; ")}\n `, Object.entries(out).map(([k, v]) => k + " " + String(v).slice(0, 400)).join("\n  "));
}
console.log(mode, { steps, undos, bad, off, ms: Date.now() - t0 }, kinds);
