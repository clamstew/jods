// node fuzz1.mjs [seconds] [first program] [mode...]: readers against a model. ROOT=... for another build
import { store, json, computed, onUpdate, flush, batch, six } from "./lib.mjs";
import { World, reader, rng, show, Comp, isObj, rawOf, prim } from "./world.mjs";
const [, , seconds = 20, first = 1, ...modes] = process.argv, has = (m) => modes.includes(m);
const errors = []; console.error = (...a) => errors.push(a);
const P = { nest: !has("flat"), writers: has("writers"), strict: !has("loose"), toggles: has("toggles"), throws: has("throws") };

export function program(id) {
  const r = rng(id * 31 + 7), p = { id, stores: 1 + r(3), comps: [], subs: [], turns: [] };
  for (let i = r(4); i > 0; i--) p.comps.push({ seed: r(1e9), on: r(3) ? r(p.stores) : -1, throws: r(4) === 0 });
  for (let i = 1 + r(4); i > 0; i--) p.subs.push({ seed: r(1e9), of: r(p.stores), at: r(3) ? 0 : r(4), stop: r(4) ? 99 : 1 + r(6), writer: P.writers && r(3) === 0, throws: P.throws && r(3) === 0, toggle: P.toggles && r(3) === 0 });
  for (let i = 2 + r(6); i > 0; i--) { const ops = []; for (let j = 1 + r(4); j > 0; j--) ops.push({ k: r(10), seed: r(1e9) }); p.turns.push({ ops, how: r(4) }); }
  return p;
}
export async function run(p, log) {
  errors.length = 0;
  const w = new World(p.id * 17 + 3, { stores: p.stores, nest: P.nest }), { S, M, model } = w, views = M.map((m) => model.view(m));
  // computed values: each reads the stores and those before it
  const CR = [], CM = [], call = (i) => (p.comps[i].on < 0 ? CR[i]() : S[p.comps[i].on]["comp" + i]);
  p.comps.forEach((c, i) => {
    const alone = c.on < 0, fn = reader(c.seed, { stores: p.stores, comps: [...Array(i).keys()], throws: alone && c.throws });
    CR[i] = computed(() => fn(S, call));
    CM[i] = new Comp(i, () => fn(views, (j) => model.comp(CM[j])));
    if (!alone) { S[c.on]["comp" + i] = CR[i]; model.set(M[c.on], "comp" + i, CM[i]); }
    log?.(`computed${i}${alone ? "" : " in s" + c.on}: ${fn.text}`);
  });
  const evaluate = (fn) => { model.cur = []; let out; try { out = fn(views, (j) => model.comp(CM[j])); } catch (e) { out = "error " + e.message; } const facts = model.cur; model.cur = null; return [out, facts]; };
  /** 1: it was written, 0: it was not, 2: maybe */
  const written = (facts, since) => { let yes = 0; for (const [o, k, inner] of facts) { if (o instanceof Comp) { let now; try { now = model.quiet?.(() => o.read()) ?? o.read(); } catch (e) { now = "threw " + e.message; } if (now !== k || (typeof k === "string" && k.startsWith("threw "))) { if (now !== k) return 1; yes = yes || 2; } else if (inner && written(inner, since)) yes = yes || 2; } else if (model.last(o, k) > since) return 1; else if (model.maybe(o, k) > since) yes = yes || 2; } return yes; };
  const subs = p.subs.map((s, i) => ({ ...s, i, fn: reader(s.seed, { stores: p.stores, comps: p.comps.map((_, i) => i), throws: s.throws }), on: false, was: false, runs: 0, late: 0 }));
  if (log) subs.forEach((s) => log(`subscriber${s.i} of s${s.of}${s.writer ? " writes w" + s.i : ""}${s.toggle ? " toggles " + ((s.i + 1) % subs.length) : ""} from turn ${s.at}, stops at ${s.stop}: ${s.fn.text}`));
  const halt = (s) => { s.on = false; s.off(); log?.(`  stop subscriber${s.i}`); };
  const odd = (t) => { let h = 7; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 3) & 1; };
  const other = (s) => (s.toggle && subs.length > 1 ? subs[(s.i + 1) % subs.length] : undefined);
  const led = new Set(subs.map(other).filter(Boolean)); // who is started and stopped by another one
  const start = (s, inside) => {
    if (inside) log?.(`  subscriber${s.i} starts`);
    s.on = s.was = true; s.runs = 0;
    try { s.off = onUpdate(S[s.of], () => {
      if (!s.on) s.late++;
      s.runs++;
      let out;
      try { out = s.fn(S, call); } catch (e) { s.out = "error " + e.message; throw e; }
      s.out = out;
      if (s.writer) S[s.of]["w" + s.i] = out;
      const x = other(s);
      if (x && odd(out) && !x.on) start(x, true); else if (x && !odd(out) && x.on) halt(x);
    }); } catch (e) { if (!/boom/.test(e.message)) throw e; s.on = false; if (inside) throw e; return; }
    if (inside) return void ((s.since = model.clock), (s.facts = [[{}, 0]]), (s.fresh = true));
    const [out, facts] = evaluate(s.fn); s.facts = facts; s.since = model.clock; s.had = out; s.runs = 0;
    if (s.writer) model.set(M[s.of], "w" + s.i, out);
    if (s.out !== out) return `subscriber${s.i} at its start has ${s.out}, not ${out}`;
  };
  const check = (when) => {
    if (errors.some((e) => !/boom/.test(String(e[0]?.message)))) return `${when}: console.error ${errors.map((e) => e[0]?.stack || e[0]).join()}`;
    if (P.writers) for (let n = 0; ; n++) { let again = 0; for (const s of subs) if (s.on && s.writer) { const [out] = evaluate(s.fn); const c = model.clock; model.set(M[s.of], "w" + s.i, out); if (model.clock !== c) again = 1; } if (!again) break; if (n > 20) { Comp.loop = true; return "loop"; } }
    for (let i = 0; i < S.length; i++) { const b = show(M[i]); if (/call stack/.test(b)) return "loop"; const a = show(S[i]); if (a !== b) return `${when}: s${i} is ${a}\n   not ${b}`; }
    for (const s of subs) if (s.on && other(s)) { const [out] = evaluate(s.fn); if (other(s).on !== !!odd(out)) return `${when}: subscriber${s.i + 1} should ${odd(out) ? "run" : "be stopped"}`; }
    for (const s of subs) {
      if (s.late) return `${when}: subscriber${s.i} ran after it was stopped`;
      if (!s.on) continue;
      const [out, facts] = evaluate(s.fn), should = written(s.facts, s.since);
      if (s.out !== out) return `${when}: subscriber${s.i} missed a change: it has ${s.out}\n   not ${out}`;
      if (P.strict && !P.writers && !P.throws && !P.toggles) {
        if (s.runs && !should) return `${when}: subscriber${s.i} ran ${s.runs} times for nothing`;
        if (s.runs > 1) return `${when}: subscriber${s.i} ran ${s.runs} times`;
        if (!s.runs && should === 1) return `${when}: subscriber${s.i} did not run, and something it read was written`;
      }
      if (s.runs) { s.facts = facts; s.since = model.clock; } s.runs = 0;
    }
  };
  for (let t = 0; t < p.turns.length; t++) {
    const turn = p.turns[t];
    for (const s of subs) if (led.has(s)) continue; else if (!s.on && !s.was && s.at <= t) { const bad = start(s); if (bad) return bad; } else if (s.on && s.stop <= t) halt(s);
    if (P.toggles || P.writers) { flush(); const bad = check("after the start"); if (bad) return bad; }
    const ops = () => {
      for (const op of turn.ops) {
        if (op.k < 7) w.write(op.seed, log && { push: (x) => log("  " + x) });
        else if (op.k === 7 && p.comps.length) { const i = op.seed % p.comps.length; let a, b; try { a = call(i); } catch (e) { a = "threw " + e.message; } try { b = CM[i].read(); } catch (e) { b = "threw " + e.message; } log?.(`  read computed${i}`); if (a !== b) throw Error(`computed${i} is ${a}\n   not ${b}`); }
        else if (op.k === 8) { const all = w.places(), at = all[op.seed % all.length]; const real = at.real(); log?.(`  json(s${at.path.join(".")})`); const a = show(json(real), { json: 1 }), b = show(at.m, { json: 1 }); if (a !== b) throw Error(`json(s${at.path.join(".")}) is ${a}\n   not ${b}`); }
        else if (op.k === 9 && op.seed % 3 === 0) { log?.("  flush()"); flush(); const bad = check("after flush()"); if (bad) throw Error(bad); }
      }
    };
    try {
      if (turn.how === 0) { log?.("batch"); batch(S[0], ops); } else { log?.("turn"); ops(); if (turn.how === 1) await null, await null; else flush(); }
      const bad = check(`turn ${t}`); if (bad) return bad;
    } catch (e) { return e.message.includes("\n") || /subscriber|computed/.test(e.message) ? e.message : e.stack; }
  }
  for (const s of subs) if (s.on) s.off();
}
/** The smallest program that still fails in the same way. */
export async function shrink(p, kind) {
  const bad = async (q) => { Comp.loop = false; const m = await run(q); return m && !Comp.loop && kindOf(m) === kind; };
  let again = true, tries = 0;
  while (again && tries < 3000) {
    again = false;
    for (let t = p.turns.length - 1; t >= 0; t--) {
      const q = { ...p, turns: p.turns.filter((_, i) => i !== t) }; tries++;
      if (await bad(q)) { p = q; again = true; continue; }
      for (let o = p.turns[t].ops.length - 1; o >= 0; o--) { const q = { ...p, turns: p.turns.map((x, i) => (i === t ? { ...x, ops: x.ops.filter((_, j) => j !== o) } : x)) }; tries++; if (await bad(q)) { p = q; again = true; } }
    }
    for (let s = p.subs.length - 1; s >= 0; s--) { const q = { ...p, subs: p.subs.filter((_, i) => i !== s) }; tries++; if (await bad(q)) { p = q; again = true; } }
    if (p.comps.length) { const q = { ...p, comps: p.comps.slice(0, -1) }; tries++; if (await bad(q)) { p = q; again = true; } }
  }
  return p;
}
export const kindOf = (m) => m.replace(/turn \d+/g, "turn").replace(/\d+/g, "").split(/\n| is | has |json\(/)[0].slice(0, 90);
const kinds = {}; let n = 0;
const end = Date.now() + seconds * 1000;
for (let id = +first; Date.now() < end; id++, n++) {
  Comp.loop = false;
  const p = program(id), m = await run(p);
  if (!m || Comp.loop || /^loop|call stack/.test(m)) continue;
  const k = kindOf(m);
  if (!kinds[k]) { kinds[k] = { n: 0 }; const q = await shrink(p, k); const lines = []; const text = await run(q, (l) => lines.push(l)); kinds[k].text = `== ${k} (program ${id})\n${lines.join("\n")}\n-> ${text}`; }
  kinds[k].n++;
  if (Object.keys(kinds).length > 5) break;
}
for (const k in kinds) console.log(kinds[k].text.slice(0, 3500), "\n   seen", kinds[k].n, "times\n");
console.log(n, "programs,", Object.keys(kinds).length, "kinds of mistakes");
