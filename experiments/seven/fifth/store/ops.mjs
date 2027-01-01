// random operations, each a function of (roots) that is done the same way on plain objects and on stores
import { rng } from "./lib.mjs";
export const canon = (roots, { ids = true, sym = true } = {}) => {
  const seen = new Map(); let n = 0;
  const go = (v, d) => {
    if (typeof v === "function") return "fn";
    if (typeof v === "symbol") return String(v);
    if (typeof v === "bigint") return v + "n";
    if (typeof v !== "object" || v === null) return Object.is(v, -0) ? "-0" : typeof v === "string" ? JSON.stringify(v) : String(v);
    if (v instanceof Date) return "D" + +v;
    if (v instanceof RegExp) return String(v);
    v = RAW(v);
    if (ids || d > 40) { if (seen.has(v)) return ids ? "#" + seen.get(v) : "…"; seen.set(v, n++); }
    if (v instanceof Map) return "M{" + [...v].map(([a, b]) => go(a, d + 1) + "=>" + go(b, d + 1)) + "}";
    if (v instanceof Set) return "S{" + [...v].map((a) => go(a, d + 1)) + "}";
    if (ArrayBuffer.isView(v)) return "T[" + v + "]";
    const keys = Reflect.ownKeys(v).filter((k) => sym || typeof k !== "symbol");
    const inner = keys.filter((k) => !(Array.isArray(v) && k === "length")).map((k) => { const p = Object.getOwnPropertyDescriptor(v, k); return String(k) + (p.enumerable ? "" : "~") + ":" + go(v[k], d + 1); }).join();
    return Array.isArray(v) ? `[${v.length}|${inner}]` : `{${Object.getPrototypeOf(v) ? "" : "0"}${inner}}`;
  };
  return roots.map((r) => go(r, 0)).join("\n");
};
const SY = Symbol("app"); let pc = {};
// where: a path of random numbers. find() walks with them, the same way on both
export const objects = (root, cap = 60, not = []) => { const no = new Set(not.map(RAW)); const out = []; const seen = new Set(); const go = (v) => { if (typeof v !== "object" || !v || (v !== root && no.has(RAW(v))) || seen.has(RAW(v)) || out.length > cap) return; const p = Object.getPrototypeOf(v); if (!Array.isArray(v) && p && p !== Object.prototype) return; seen.add(RAW(v)); out.push(v); for (const k of Object.keys(v)) if (k[0] !== "_") go(v[k]); }; go(root); return out; };
export function makeOp(r, o = {}) {
  const R = () => r();
  const nRoots = o.roots || 1;
  const cur = r.i(nRoots); const pickObj = (pred = () => true, same) => { const w = o.nest ? cur : r.i(nRoots), x = r(); if (o.nest && same && r() < 0.35) { const z = r.i(nRoots); return [`ROOT${z}`, (roots) => roots[z]]; } return [`obj(${w},${x.toFixed(3)})`, (roots) => { const all = objects(roots[w], 60, o.nest ? roots : []).filter(pred); return all.length ? all[Math.floor(x * all.length)] : undefined; }]; };
  const listP = (v) => Array.isArray(v), objP = (v) => !Array.isArray(v);
  const keyN = () => r.pick(["a", "b", "c", "list", "list2", "length", "0", "1", "x y", ...(!process.env.TS ? [] : ["toString"]), "id"]);
  let c = 0;
  // a maker of values
  const val = (d = 0) => {
    const t = r();
    if (t < 0.3 || d > 2) { const v = r.pick([0, 1, 2, 3, "a", "b", "", null, true, false, undefined, NaN, -0, 1e9]); return [() => v, String(v)]; }
    if (t < 0.45) { const v = r.i(5); return [() => ({ id: v }), `{id:${v}}`]; }
    if (t < 0.6) { const n = r.i(4), vs = Array.from({ length: n }, () => val(d + 1)); return [(R) => vs.map((v) => v[0](R)), `[${vs.map((v) => v[1])}]`]; }
    if (t < 0.72) { const vs = Array.from({ length: r.i(4) }, () => [keyN(), val(d + 1)]); return [(R) => Object.fromEntries(vs.map(([k, v]) => [k, v[0](R)])), `{${vs.map(([k, v]) => k + ":" + v[1])}}`]; }
    if (t < 0.9 && !o.noAlias) { const [s, f] = pickObj(() => true, 1); return [(R) => f(R), s]; }
    if (t < 0.93) return [() => { const a = [1, , 3]; return a; }, "[1,,3]"];
    if (o.calc && t < 0.96) { const q = o.calc === 1 ? r.i(3) : r.pick([0, 2]); return [() => calc(q), "calc" + q]; }
    if (o.pool && t < 0.99) { const q = r.i(3); return [() => pool(q), "pool" + q]; }
    if (o.special && t < 0.98) { const q = r.i(7); return [() => [() => new Date(5), () => new Map([[1, { id: 1 }]]), () => new Set([1]), () => /a/g, () => new Uint8Array(2), () => Object.assign(Object.create(null), { id: 1 }), () => new Date(NaN)][q](), "special" + q]; }
    if (o.frozen && t < 0.995) { const q = r.i(4); return [() => frozenKinds[q](), "frozen" + q]; }
    return [() => 7, "7"];
  };
  const topv = (d) => { const v = val(d); return [(R) => { pc = {}; return v[0](R); }, v[1]]; };
  const idx = () => r.pick([0, 1, 2, -1, -2, 5, NaN, undefined, 1.5, -100, 100, "1"]);
  const args = (n) => Array.from({ length: n }, () => topv(1));
  const call = (m, as) => { const [s, f] = pickObj(listP); return [`${s}.${m}(${as.map((a) => a[1])})`, (roots) => { const l = f(roots); return l && l[m](...as.map((a) => a[0](roots))); }]; };
  const lit = (v) => [() => v, String(v)];
  const cmps = [[() => undefined, "undefined"], [() => (a, b) => (JSON.stringify(a) ?? "") < (JSON.stringify(b) ?? "") ? -1 : (JSON.stringify(a) ?? "") > (JSON.stringify(b) ?? "") ? 1 : 0, "byjson"], [() => (a, b) => (b?.id ?? 0) - (a?.id ?? 0), "byid"]];
  const safeCmp = cmps.slice(1);
  const ops = {
    set: () => { const [s, f] = pickObj(objP), k = keyN(), v = topv(0); return [`${s}.${k}=${v[1]}`, (R) => { const t = f(R); if (t) t[k] = v[0](R); }]; },
    setI: () => { const [s, f] = pickObj(listP), k = r.pick([0, 1, 2, 3, ...(o.clean ? [] : [6, "n", "01"])]), v = topv(0); return [`${s}[${k}]=${v[1]}`, (R) => { const t = f(R); if (t) t[k] = v[0](R); }]; },
    inc: () => { const [s, f] = pickObj(objP); return [`${s}.id++`, (R) => { const t = f(R); if (t) t.id++; }]; },
    del: () => { const [s, f] = pickObj(), k = r.pick([keyN(), "0", "1"]); return [`delete ${s}.${k}`, (R) => { const t = f(R); if (t && !(Array.isArray(t) && k === "length")) return delete t[k]; }]; },
    len: () => { const [s, f] = pickObj(listP), n = r.pick([0, 1, 2, 5, 3, -1, 1.5]); return [`${s}.length=${n}`, (R) => { const t = f(R); if (t) t.length = n; }]; },
    push: () => call("push", args(r.i(4))), pop: () => call("pop", []), shift: () => call("shift", []), unshift: () => call("unshift", args(r.i(3))),
    splice: () => { const n = r.i(5); return call("splice", n === 0 ? [] : n === 1 ? [lit(idx())] : [lit(idx()), lit(idx()), ...args(n - 2)]); },
    sort: () => call("sort", [r.pick(safeCmp)]), reverse: () => call("reverse", []),
    fill: () => call("fill", [topv(1), ...[lit(idx()), lit(idx())].slice(r.i(3))]), copyWithin: () => call("copyWithin", [lit(idx()), lit(idx()), lit(idx())].slice(0, 1 + r.i(3))),
    ro: () => { const m = r.pick(["at", "slice", "toReversed", "toSpliced", "with", "toSorted", "concat", "indexOf", "includes", "lastIndexOf", "join", "flat", "keys", "entries", "values"]);
      if (m === "toSorted") return call(m, [r.pick(safeCmp)]); if (m === "with") return call(m, [lit(idx()), topv(1)]); if (m === "concat") return call(m, args(r.i(3)));
      if (m === "join") return call("map", [[() => (x) => typeof x, "typeof"]]); if (/keys|entries|values/.test(m)) { const [s, f] = pickObj(listP); return [`[...${s}.${m}()]`, (R) => { const l = f(R); return l && [...l[m]()]; }]; }
      if (/ndexOf|includes/.test(m)) { const a = pickObj(); return call(m, [r() < 0.7 ? [a[1], a[0]] : topv(1), ...(r() < 0.3 ? [lit(idx())] : [])]); }
      return call(m, [lit(idx()), lit(idx())].slice(r.i(3))); },
    rewrite: () => { const [s, f] = pickObj(listP), q = r.i(5); return [`${s} ${["filter in place", "swap", "loop push", "loop splice", "move first to end"][q]}`, (R) => { const l = f(R); if (!l) return; if (q === 0) { let j = 0; for (let i = 0; i < l.length; i++) if (i % 2) l[j++] = l[i]; l.length = j; } else if (q === 1) { if (l.length > 1) [l[0], l[l.length - 1]] = [l[l.length - 1], l[0]]; } else if (q === 2) { let n = 0; for (const x of l) { if (n++ > 6) break; if (n < 3) l.push(x); } return n; } else if (q === 3) { const out = []; l.forEach((x, i) => { out.push(x); if (i % 2) l.splice(i, 1); }); return out; } else if (l.length) l.push(l.shift()); }]; },
    assign: () => { const [s, f] = pickObj(objP), [s2, g] = pickObj(objP); return [`Object.assign(${s},${s2})`, (R) => { const a = f(R), b = g(R); if (a && b) Object.assign(a, b); }]; },
    spread: () => { const [s, f] = pickObj(objP), k = keyN(), v = topv(0); return [`${s}.${k}={...${s},a:${v[1]}}`, (R) => { const t = f(R); if (t) t[k] = { ...t, a: v[0](R) }; }]; },
    mapTo: () => { const [s, f] = pickObj(objP), [s2, g] = pickObj(listP), q = r.i(4); return [`${s}.list=${s2}.${["map", "filter", "slice", "spread"][q]}`, (R) => { const t = f(R), l = g(R); if (t && Array.isArray(l)) t.list = q === 0 ? l.map((x) => (x && typeof x === "object" && !R.some((z) => RAW(z) === RAW(x)) && !Array.isArray(x) && Object.getPrototypeOf(x) === Object.prototype ? { ...x, c: 1 } : x)) : q === 1 ? l.filter((x, i) => i % 2) : q === 2 ? l.slice(0, 2) : [...l]; }]; },
    query: () => { const [s, f] = pickObj(), k = keyN(); return [`query ${s} ${k}`, (R) => { const t = f(R); return t && [k in t, Object.hasOwn(t, k), Object.keys(t), Reflect.ownKeys(t), Object.values(t), Object.entries(t)]; }]; },
    gone: () => { const [s, f] = pickObj(listP), q = r.i(3); return [`hold ${s} ${q}`, (R) => { const l = f(R); if (!l || !l.length) return; const x = q === 0 ? l.pop() : q === 1 ? l.splice(0, 1)[0] : l.shift(); if (x && typeof x === "object" && Object.getPrototypeOf(x) === Object.prototype) x.id = 99; l.push(x); return x; }]; },
  };
  if (o.sym) ops.symbol = () => { const [s, f] = pickObj(objP), v = topv(0); return [`${s}[sym]=${v[1]}`, (R) => { const t = f(R); if (t) t[SY] = v[0](R); }]; };
  if (o.define) ops.define = () => { const [s, f] = pickObj(objP), k = keyN(), v = topv(0), q = r.i(4); return [`define ${s}.${k}=${v[1]} ${q}`, (R) => { const t = f(R); if (t) Object.defineProperty(t, k, { value: v[0](R), enumerable: !(q & 1), configurable: true, writable: true }); }]; };
  const names = o.only || Object.keys(ops);
  const nm = r.pick(names);
  const [s, f] = ops[nm]();
  return { s, f, nm };
}
export const fresh = (k = 0) => ({ a: 1, b: { id: 1 }, c: null, list: [{ id: 1, n: [1, 2] }, { id: 2 }, { id: 3, b: { id: 4 } }], list2: [3, 1, 2, k] });
const ND = Symbol.for("jods.n");
export const RAW = (v) => { const n = v[ND]; return n?.o ?? v; };
export const flags = { thaw: false };
const fz = (x) => (flags.thaw ? x : Object.freeze(x));
export const frozenKinds = [() => fz({ id: 1, a: fz([1, { id: 2 }]) }), () => fz([{ id: 1 }, { id: 2 }]), () => flags.thaw ? { id: 7, b: { id: 1 } } : Object.seal({ id: 7, b: { id: 1 } }), () => flags.thaw ? [1, 2] : Object.preventExtensions([1, 2])];

import { computed } from "./lib.mjs";
// rows with a getter or a computed value that reads only the row
const calc = (q) => { if (q === 0) return { id: 1, get g() { return "g" + this.id; } }; if (q === 1) { if (flags.thaw) return { id: 2, c: undefined, get cc() { return 7; } }; return { id: 2, c: undefined, cc: computed(() => 7) }; } return { id: 3, get g() { return { deep: this.id, b: this.b }; } }; };
const mkPool = () => [{ id: 1, b: { id: 5, a: [1, { id: 9 }] } }, [{ id: 1 }, { id: 2 }], { id: 7, list: [{ id: 1, b: { id: 2 } }] }];
const deepF = (x) => { if (x && typeof x === "object") { Object.values(x).forEach(deepF); Object.freeze(x); } return x; };
const P = deepF(mkPool());
const pool = (q) => (flags.thaw ? (pc[q] ||= mkPool()[q]) : P[q]);
