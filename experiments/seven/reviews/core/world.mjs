// A few stores, and a plain model that gets the same writes. The model knows itself what was written and what somebody read.
import { store, computed } from "./lib.mjs";
const NODE = Symbol.for("jods.n");
export const rawOf = (v) => (v !== null && typeof v === "object" && v[NODE]?.o) || v;
export const isObj = (v) => v !== null && typeof v === "object";
export function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (t ^ (t >>> 14)) >>> 0; };
  return (n) => next() % n;
}
export const prim = (v) => (typeof v === "string" ? JSON.stringify(v) : Object.is(v, -0) ? "-0" : typeof v === "function" ? "fn" : String(v));
/** A computed value of the model: made anew each time. */
export class Comp { constructor(id, read) { this.id = id; this.read = () => { if (this.runs) { Comp.loop = true; return "loop"; } this.runs = true; try { return read(); } finally { this.runs = false; } }; } }
export const ALL = "*all*", KEYS = "*keys*";

export class Model {
  constructor() { this.clock = 1; this.at = new WeakMap(); this.cur = null; this.proxies = new WeakMap(); }
  wrote(o, k) { let m = this.at.get(o); if (!m) this.at.set(o, (m = new Map())); m.set(k, ++this.clock); }
  last(o, k) { return this.at.get(o)?.get(k) || 0; }
  /** The same object again: jods can count that as a write, when it was put there inside of a new list. */
  again(o, k, v) { if (!isObj(v)) return; let m = (this.may ||= new WeakMap()).get(o); if (!m) this.may.set(o, (m = new Map())); m.set(Array.isArray(o) ? ALL : k, ++this.clock); }
  maybe(o, k) { return this.may?.get(o)?.get(k) || 0; }
  /** Reads through this are written down in `cur`. */
  view(o) {
    if (!isObj(o) || o instanceof Date || o instanceof Map) return o;
    let p = this.proxies.get(o);
    if (p) return p;
    const me = this, log = (k) => me.cur?.push([o, Array.isArray(o) ? ALL : k]);
    p = new Proxy(o, {
      get(_, k) {
        const v = o[k];
        if (typeof k === "symbol") return v;
        if (v instanceof Comp) { log(k); return me.view(me.comp(v)); }
        if (typeof v === "function") return v;
        log(k);
        return me.view(v);
      },
      has(_, k) { log(k); return k in o; },
      ownKeys() { log(KEYS); return Reflect.ownKeys(o); },
      getOwnPropertyDescriptor(_, k) { log(KEYS); return Reflect.getOwnPropertyDescriptor(o, k); },
      set() { throw Error("a reader writes"); },
    });
    this.proxies.set(o, p);
    return p;
  }
  /** The value of a computed value now. It is a fact of its own for who reads it. */
  comp(c) {
    const before = this.cur; this.cur = [];
    let v, threw = false;
    try { v = c.read(); } catch (e) { threw = true; v = e; }
    const facts = this.cur; this.cur = before;
    before?.push([c, threw ? "threw " + v.message : v, facts]);
    if (threw) throw v;
    return v;
  }
  set(o, k, v) {
    if (Array.isArray(o)) { if (Object.hasOwn(o, k) && Object.is(o[k], v)) return this.again(o, k, v); o[k] = v; this.wrote(o, ALL); return; }
    const had = Object.hasOwn(o, k);
    if (had && Object.is(o[k], v)) return this.again(o, k, v);
    if (k === "__proto__") Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true }); else o[k] = v;
    this.wrote(o, k); if (!had) this.wrote(o, KEYS);
  }
  del(o, k) { if (!Object.hasOwn(o, k)) return; delete o[k]; if (Array.isArray(o)) this.wrote(o, ALL); else { this.wrote(o, k); this.wrote(o, KEYS); } }
  call(o, name, args) { const r = o[name](...args); this.wrote(o, ALL); return r; }
}

/** All of it as text. The same object twice is `#n`, so it also says what is the same. */
export function show(v, o = {}) {
  const seen = new Map();
  const go = (v) => {
    if (!isObj(v)) return prim(v);
    if (v instanceof Date) return "day" + +v;
    if (v instanceof Map) return "map" + v.get("id");
    const id = rawOf(v);
    if (seen.has(id) && !o.tree) return "#" + seen.get(id);
    if (o.tree) { if (o.tree > 0 && seen.size > 4000) return "..."; if (go.path.includes(id)) return "^" + (go.path.length - go.path.indexOf(id)); }
    seen.set(id, seen.size);
    go.path.push(id);
    let text;
    if (Array.isArray(v)) { const a = []; for (let i = 0; i < v.length; i++) a.push(i in v ? go(v[i]) : o.json ? "undefined" : "hole"); text = "[" + a.join() + "]"; }
    else text = "{" + (o.sort ? Object.keys(v).sort() : Object.keys(v)).filter((k) => !(o.data && isCompAt(v, k))).map((k) => { let x; try { x = v[k]; if (x instanceof Comp) x = x.read(); } catch (e) { return k + ":threw " + e.message; } return k + ":" + go(x); }).join() + "}";
    go.path.pop();
    return text;
  };
  go.path = [];
  return go(v);
}
const isCompAt = (v, k) => { const x = Object.getOwnPropertyDescriptor(rawOf(v), k)?.value; return x instanceof Comp || (typeof x === "function" && x[Symbol.for("jods.cv")]); };

export const keys = ["a", "b", "c", "sub", "list", "n", "0", "x.y", "length", ""];
export class World {
  constructor(seed, { stores = 2, nest = true, cross = false, funcs = false } = {}) {
    this.r = rng(seed); this.model = new Model(); this.S = []; this.M = []; this.nest = nest; this.held = []; this.kept = []; this.cross = cross;
    for (let i = 0; i < stores; i++) {
      const [real, model] = this.object(this.r, 2, i, true);
      this.M.push(model); this.S.push(store(real));
    }
  }
  object(r, depth, own, root) {
    const real = {}, model = {};
    const n = root ? 4 : r(4);
    for (let i = 0; i < n; i++) { const k = root && i < 2 ? ["list", "sub"][i] : keys[r(keys.length)]; const [a, b] = root && i === 0 ? this.list(r, 1, own) : root && i === 1 ? this.object(r, 1, own) : this.value(r, depth - 1, own); real[k] = a; model[k] = b; }
    return [real, model];
  }
  list(r, depth, own) { const real = [], model = []; for (let i = r(4); i > 0; i--) { const [a, b] = this.value(r, depth - 1, own); real.push(a); model.push(b); } return [real, model]; }
  /** A value for a place in the store `own`: [for the store, for the model] */
  value(r, depth, own) {
    const k = r(16);
    if (k < 6) { const v = r(4); return [v, v]; }
    if (k < 7) { const v = ["", "a", "b", "0"][r(4)]; return [v, v]; }
    if (k < 8) { const v = [null, undefined, NaN, true, false, -0][r(6)]; return [v, v]; }
    if (k < 11) return depth > 0 ? this.object(r, depth, own) : [1, 1];
    if (k < 13) return depth > 0 ? this.list(r, depth, own) : [2, 2];
    if (!this.S.length || !this.S[own]) return [3, 3];
    const all = this.places(own), mine = this.kept.filter((x) => x.own === own), at = mine.length && r(3) === 0 ? mine[r(mine.length)] : all[r(all.length)];
    if (!at || at.own !== own) return [4, 4];
    if (k < 14) return [at.real(), at.m];
    if (k < 15) { const p = at.real(); return Array.isArray(p) ? [[...p], [...at.m]] : [{ ...p }, this.spread(at.m)]; }
    if (this.nest && this.S.length > 1) { const i = r(this.S.length); return [this.S[i], this.M[i]]; }
    return [5, 5];
  }
  spread(m) { const out = {}; for (const k of Object.keys(m)) out[k] = m[k] instanceof Comp ? this.quiet(() => { try { return this.model.comp(m[k]); } catch { return "threw"; } }) : m[k]; return out; }
  quiet(fn) { const c = this.model.cur; this.model.cur = null; try { return fn(); } finally { this.model.cur = c; } }
  /** All objects that are in the model from store `from` (or from all of them), and how to get there in the real one. */
  places(from) {
    const out = [], seen = new Set();
    const queue = (from === undefined ? this.M.map((m, i) => [m, [i], i]) : [[this.M[from], [from], from]]);
    while (queue.length && out.length < 40) {
      const [m, path, own] = queue.shift();
      if (seen.has(m)) continue;
      seen.add(m);
      const at = { m, path, own, real: () => this.go(path) };
      out.push(at);
      for (const k of Object.keys(m)) { const v = m[k]; if (isObj(v) && !(v instanceof Comp) && !(v instanceof Date) && !(v instanceof Map)) { const s = this.M.indexOf(v); queue.push([v, [...path, k], s < 0 ? own : s]); } }
    }
    return out;
  }
  go([i, ...path]) { let o = this.S[i]; for (const k of path) { o = o[k]; if (!isObj(o)) throw Error(`there is no object at ${[i, ...path]} (${k})`); } return o; }
  /** One write. */
  write(seed, log) {
    const r = rng(seed), all = this.places(), old = this.kept.length && r(5) === 0 && this.kept[r(this.kept.length)], at = old || all[r(all.length)], { m, own } = at, o = at.real(), M = this.model, where = (old ? "kept " : "") + "s" + at.path.join(".");
    if (r(5) === 0) { this.kept.push({ m, own, path: at.path, real: () => o }); if (this.kept.length > 5) this.kept.shift(); log?.push(`keep ${where}`); }
    const val = () => this.value(r, 2, own);
    const say = (t) => log?.push(where + t);
    if (Array.isArray(m)) {
      const k = r(17), n = m.length;
      if (k < 3) { const [a, b] = val(); say(`.push(${show(b)})`); o.push(a); M.call(m, "push", [b]); }
      else if (k === 3) { say(".pop()"); this.back(o.pop(), M.call(m, "pop", []), own); }
      else if (k === 4) { say(".shift()"); this.back(o.shift(), M.call(m, "shift", []), own); }
      else if (k === 5) { const [a, b] = val(), [c, d] = val(); say(`.unshift(${show(b)}, ${show(d)})`); o.unshift(a, c); M.call(m, "unshift", [b, d]); }
      else if (k === 6 || k === 7) { const i = r(n + 1), d = r(3), [a, b] = val(), add = r(2); say(`.splice(${i}, ${d}${add ? ", " + show(b) : ""})`); const x = add ? o.splice(i, d, a) : o.splice(i, d), y = M.call(m, "splice", add ? [i, d, b] : [i, d]); if (x.length !== y.length) throw Error("splice() gives something else"); x.forEach((v, i) => this.back(v, y[i], own)); }
      else if (k === 8) { const by = (a, b) => { const x = show(a), y = show(b); return x < y ? -1 : x > y ? 1 : 0; }; if (r(2)) { say(".sort(by text)"); o.sort(by); M.call(m, "sort", [by]); } else { say(".sort(by type)"); const by2 = (a, b) => (typeof a > typeof b ? 1 : typeof a < typeof b ? -1 : 0); const out = o.sort(by2); M.call(m, "sort", [by2]); if (out !== at.real()) throw Error("sort() does not give the list"); } }
      else if (k === 9) { say(".reverse()"); if (o.reverse() !== at.real()) throw Error("reverse() does not give the list"); M.call(m, "reverse", []); }
      else if (k === 10) { const [a, b] = val(), i = r(n + 1), j = r(n + 1); say(`.fill(${show(b)}, ${i}, ${j})`); o.fill(a, i, j); M.call(m, "fill", [b, i, j]); }
      else if (k === 11) { const i = r(n + 1), j = r(n + 1), e = r(n + 1); say(`.copyWithin(${i}, ${j}, ${e})`); o.copyWithin(i, j, e); M.call(m, "copyWithin", [i, j, e]); }
      else if (k === 12) { const i = r(n + 2), [a, b] = val(); say(`[${i}] = ${show(b)}`); o[i] = a; M.set(m, i, b); }
      else if (k === 13) { const i = r(n + 2); say(`.length = ${i}`); o.length = i; M.set(m, "length", i); }
      else if (k === 14) { const i = r(n + 1); say(`delete [${i}]`); delete o[i]; M.del(m, String(i)); }
      else if (k === 15 && this.held.length) { const h = this.held.filter((h) => h.own === own), x = h[r(h.length || 1)]; if (x) { say(`.push(held ${show(x.m)})`); o.push(x.o); M.call(m, "push", [x.m]); } }
      else { const [a, b] = val(), i = n && r(n); say(`[${i}] = ${show(b)}`); o[i] = a; M.set(m, i, b); }
    } else {
      const names = Object.keys(m).filter((k) => !/^w\d/.test(k)), k = r(3) && names.length ? names[r(names.length)] : keys[r(keys.length)], old = Object.hasOwn(m, k) ? m[k] : undefined, how = r(12);
      if (old instanceof Comp && how < 9) return say(`.${k}: is computed`);
      if (how < 6) { const [a, b] = val(); say(`.${k} = ${show(b)}`); o[k] = a; M.set(m, k, b); }
      else if (how < 8) { say(`: delete .${k}`); delete o[k]; M.del(m, k); }
      else if (how === 8 && Array.isArray(old)) {
        const way = r(6), i = r(3); say(`.${k} = new list (${["filter", "map", "slice", "concat", "reversed copy", "copy of rows"][way]})`);
        const p = o[k], q = old;
        const f = [(l) => l.filter((x, j) => j % 2 === i % 2), (l) => l.map((x) => x), (l) => l.slice(i), (l) => l.concat([1], l), (l) => [...l].reverse(), null][way];
        if (f) { o[k] = f(p); M.set(m, k, f(q)); } else { o[k] = p.map((x) => (isObj(x) && !Array.isArray(x) && !this.S.includes(x) ? { ...x } : x)); M.set(m, k, q.map((x) => (isObj(x) && !Array.isArray(x) && !this.M.includes(x) ? this.spread(x) : x))); }
      }
      else if (how === 9) { const n = 1 + r(3), a = {}, b = {}; for (let i = 0; i < n; i++) { const k = keys[r(keys.length)]; if (m[k] instanceof Comp) continue; [a[k], b[k]] = val(); } say(` assign ${show(b)}`); Object.assign(o, a); for (const k of Object.keys(b)) M.set(m, k, b[k]); }
      else if (how === 10 && typeof old === "number") { say(`.${k}++`); o[k]++; M.set(m, k, old + 1); }
      else if (how === 11) { say(`.${k} = itself`); if (old instanceof Comp || !Object.hasOwn(m, k)) return; o[k] = o[k]; M.set(m, k, old); }
      else { const [a, b] = val(); if (old instanceof Comp) return; say(`.${k} = ${show(b)}`); o[k] = a; M.set(m, k, b); }
    }
  }
  back(real, model, own) {
    if (isObj(model) !== isObj(real)) throw Error("it gives back something else");
    if (isObj(model)) { if (show(real) !== show(model)) throw Error(`it gives back ${show(real)}, not ${show(model)}`); const i = this.M.indexOf(model); this.held.push({ o: real, m: model, own }); if (this.held.length > 6) this.held.shift(); }
    else if (!Object.is(real, model)) throw Error("it gives back another value");
  }
}

/** A random reader: the same function reads the real stores, or the model. It gives a text. */
const kinds = ["value", "value", "value", "keys", "in", "own", "forin", "entries", "length", "map", "filter", "find", "at", "spread", "iterate", "json", "same", "includes", "values", "reduce", "slice", "typeof"];
export function reader(seed, { comps = [], stores = 2, throws = false, cond = true } = {}) {
  const r = rng(seed), steps = [];
  for (let i = 1 + r(4); i > 0; i--) {
    const path = [r(stores)];
    for (let j = 1 + r(3); j > 0; j--) path.push(r(4) ? keys[r(5)] : r(3) ? String(r(3)) : keys[r(keys.length)]);
    steps.push({ path, kind: kinds[r(kinds.length)], key: keys[r(keys.length)], path2: [path[0], keys[r(5)], String(r(2))], stop: cond && r(5) === 0, boom: throws && r(4) === 0 });
  }
  if (comps.length && r(2)) steps.splice(r(steps.length + 1), 0, { comp: comps[r(comps.length)] });
  const fn = (roots, comp) => {
    const out = [];
    for (const s of steps) {
      if (s.comp !== undefined) { let v; try { v = comp(s.comp); } catch (e) { v = "threw " + e.message; } out.push(cut(v)); continue; }
      let o = roots[s.path[0]], bad;
      for (const k of s.path.slice(1)) { if (!isObj(o)) { bad = "none at " + k; break; } const v = o[k]; if (typeof v === "function") { bad = "fn"; break; } o = v; }
      if (s.boom && o === 1) throw Error("boom");
      const t = bad ?? what(s, o, roots);
      out.push(cut(t));
      if (s.stop && !bad && !isObj(o) && o) break; // what it reads next depends on what it has read
    }
    return out.join("|");
  };
  fn.text = steps.map((s) => (s.comp !== undefined ? "computed" + s.comp : `${s.kind}(s${s.path.join(".")}${["in", "own"].includes(s.kind) ? ", " + s.key : ""}${s.kind === "same" ? ", s" + s.path2.join(".") : ""})${s.stop ? " then maybe stop" : ""}`)).join("; ");
  return fn;
}
const short = (v) => (isObj(v) ? (Array.isArray(v) ? "list" : "object") : prim(v));
function what(s, o, roots) {
  if (!isObj(o)) return prim(o);
  const list = Array.isArray(o);
  switch (s.kind) {
    case "value": case "typeof": return short(o);
    case "keys": return Object.keys(o).join();
    case "in": return s.key + (s.key in o);
    case "own": return s.key + Object.hasOwn(o, s.key);
    case "forin": { const a = []; for (const k in o) a.push(k); return a.join(); }
    case "entries": return Object.entries(o).map(([k, v]) => k + short(v)).join();
    case "values": return Object.values(o).map(short).join();
    case "length": return short(o.length);
    case "map": return list ? o.map((x) => (isObj(x) ? short(x.a) : prim(x))).join() : short(o.a);
    case "filter": return list ? String(o.filter((x) => isObj(x) && x.n).length) : short(o.n);
    case "find": return list ? short(o.find((x) => isObj(x))?.b) : short(o.b);
    case "at": return list ? short(o.at(-1)) : short(o.c);
    case "spread": return list ? [...o].map(short).join() : Object.keys({ ...o }).join();
    case "iterate": { if (!list) return short(o.sub); let t = ""; for (const x of o) t += short(x); return t; }
    case "json": if (hasStore(o, roots)) return "store inside"; try { return JSON.stringify(o) ?? "none"; } catch (e) { return e instanceof TypeError ? "circle" : "threw " + e.message; }
    case "same": { let p = roots[s.path2[0]]; for (const k of s.path2.slice(1)) { if (!isObj(p)) return "none"; p = p[k]; if (typeof p === "function") return "fn"; } return String(p === o); }
    case "includes": return list ? `${o.includes(1)} ${o.indexOf(0)} ${o.lastIndexOf(2)}` : short(o.a);
    case "reduce": return list ? o.reduce((t, x) => t + short(x), "") : short(o.a);
    case "slice": return list ? o.slice(1).map(short).join() : short(o.list);
  }
}

/** Is a store in it? It reads all of it. */
function hasStore(v, roots, seen = new Set()) {
  if (!isObj(v) || seen.has(v)) return false;
  if (roots.includes(v)) return true;
  seen.add(v);
  let yes = false;
  for (const k of Object.keys(v)) if (hasStore(v[k], roots, seen)) yes = true;
  return yes;
}

const cut = (t) => { if (typeof t !== "string" || t.length < 300) return t; let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return t.slice(0, 120) + "~" + t.length + "~" + h; };
