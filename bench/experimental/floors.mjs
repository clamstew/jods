// V8 floors: what does a Proxy trap cost next to a plain property, an accessor
// and a signal read/write?  usage: node floors.mjs   (JSON on stdout, table on stderr)
//
// Every variant is compiled from its own source text, so no two variants share
// an inline cache.  Each call performs N operations over 16 objects (or 1024
// array slots) so the access cannot be hoisted out of the loop; the "loop only"
// row is the cost to subtract.
import * as P from "@preact/signals-core";
import * as A from "alien-signals";
import { proxy as vproxy } from "valtio/vanilla";
import { run, print, fresh } from "./harness.mjs";

const N = 256;
const env = { P, A, vproxy, N };
const v = (body) => () => ({ f: fresh(["env"], body)(env), ops: N });

const objs = `const objs = Array.from({length:16}, (_, i) => ({count: i, a: 1, b: 2}));`;
const loopR = (expr) =>
  `return () => { let s = 0; for (let i = 0; i < env.N; i++) s += ${expr}; return s; };`;
const loopW = (stmt) =>
  `let k = 0; return () => { for (let i = 0; i < env.N; i++) { ${stmt}; } return k; };`;

const tests = {
  "read: named property": {
    "loop only": v(`${objs} ${loopR("i & 15")}`),
    "plain object": v(`${objs} ${loopR("objs[i & 15].count")}`),
    "own accessor (shared getter)": v(`
      const get = function () { return this.$r.count; };
      const set = function (x) { this.$r.count = x; };
      const xs = Array.from({length:16}, (_, i) => {
        const o = {}; Object.defineProperty(o, '$r', { value: {count: i, a: 1, b: 2} });
        Object.defineProperty(o, 'count', { get, set, enumerable: true, configurable: true });
        return o; });
      ${loopR("xs[i & 15].count")}`),
    "prototype accessor (class)": v(`
      class S { constructor(i) { this.r = {count: i, a: 1, b: 2}; } get count() { return this.r.count; } set count(x) { this.r.count = x; } }
      const xs = Array.from({length:16}, (_, i) => new S(i));
      ${loopR("xs[i & 15].count")}`),
    "accessor + tracking check": v(`
      let active; const st = { set(a) { active = a; } };
      const track = (o) => { o.hits = (o.hits | 0) + 1; };
      class S { constructor(i) { this.r = {count: i, a: 1, b: 2}; } get count() { if (active !== undefined) track(this); return this.r.count; } }
      const xs = Array.from({length:16}, (_, i) => new S(i));
      ${loopR("xs[i & 15].count")}`),
    "preact signal .value": v(`
      const xs = Array.from({length:16}, (_, i) => env.P.signal(i));
      ${loopR("xs[i & 15].value")}`),
    "alien signal s()": v(`
      const xs = Array.from({length:16}, (_, i) => env.A.signal(i));
      ${loopR("xs[i & 15]()")}`),
    "Proxy, empty handler": v(`${objs}
      const xs = objs.map(o => new Proxy(o, {}));
      ${loopR("xs[i & 15].count")}`),
    "Proxy, get trap t[k]": v(`${objs}
      const h = { get(t, k) { return t[k]; } };
      const xs = objs.map(o => new Proxy(o, h));
      ${loopR("xs[i & 15].count")}`),
    "Proxy, get trap Reflect.get": v(`${objs}
      const h = { get(t, k, r) { return Reflect.get(t, k, r); } };
      const xs = objs.map(o => new Proxy(o, h));
      ${loopR("xs[i & 15].count")}`),
    "Proxy, handler = class instance": v(`${objs}
      class M { constructor(t) { this.t = t; this.n = undefined; } get(t, k) { return t[k]; } }
      const xs = objs.map(o => new Proxy(o, new M(o)));
      ${loopR("xs[i & 15].count")}`),
    "Proxy, realistic trap (untracked)": v(`${objs}
      let active; const wm = new WeakMap();
      class M { constructor(t) { this.t = t; this.n = undefined; }
        get(t, k) { const v = t[k]; if (active !== undefined) this.n = k;
          if (typeof v === 'object' && v !== null) return wm.get(v); return v; } }
      const xs = objs.map(o => new Proxy(o, new M(o)));
      ${loopR("xs[i & 15].count")}`),
    "Proxy on empty target, data in handler": v(`${objs}
      class M { constructor(t) { this.t = t; } get(_, k) { return this.t[k]; } }
      const xs = objs.map(o => new Proxy({}, new M(o)));
      ${loopR("xs[i & 15].count")}`),
    "valtio proxy (no get trap)": v(`${objs}
      const xs = objs.map(o => env.vproxy(o));
      ${loopR("xs[i & 15].count")}`),
  },
  "read: array index": {
    "plain array": v(`const arr = Array.from({length:1024}, (_, i) => i);
      ${loopR("arr[(i * 7) & 1023]")}`),
    "Proxy(array), empty handler": v(`const arr = Array.from({length:1024}, (_, i) => i);
      const p = new Proxy(arr, {});
      ${loopR("p[(i * 7) & 1023]")}`),
    "Proxy(array), get trap t[k]": v(`const arr = Array.from({length:1024}, (_, i) => i);
      const p = new Proxy(arr, { get(t, k) { return t[k]; } });
      ${loopR("p[(i * 7) & 1023]")}`),
    "Proxy(array), 16 hot indices": v(`const arr = Array.from({length:1024}, (_, i) => i);
      const p = new Proxy(arr, { get(t, k) { return t[k]; } });
      ${loopR("p[i & 15]")}`),
    "Proxy({} target) over array data": v(`const arr = Array.from({length:1024}, (_, i) => i);
      const p = new Proxy({}, { get(t, k) { return arr[k]; } });
      ${loopR("p[(i * 7) & 1023]")}`),
    "preact signal per slot": v(`const arr = Array.from({length:1024}, (_, i) => env.P.signal(i));
      ${loopR("arr[(i * 7) & 1023].value")}`),
  },
  "lookup primitives": {
    "WeakMap.get(obj)": v(`${objs} const wm = new WeakMap(objs.map(o => [o, 1]));
      ${loopR("wm.get(objs[i & 15])")}`),
    "Map.get(string key)": v(`const keys = ['count','a','b','id','label','n','x','y']; const m = new Map(keys.map((k, i) => [k, i]));
      ${loopR("m.get(keys[i & 7])")}`),
    "obj[symbol] (same shape)": v(`const S = Symbol(); const xs = Array.from({length:16}, (_, i) => { const o = {count: i, a: 1, b: 2}; o[S] = i; return o; });
      ${loopR("xs[i & 15][S]")}`),
    "obj[symbol] (16 shapes)": v(`const S = Symbol(); const xs = Array.from({length:16}, (_, i) => { const o = {}; o['k' + i] = 1; o.count = i; o[S] = i; return o; });
      ${loopR("xs[i & 15][S]")}`),
    "linear scan, 3-node list": v(`
      const mk = (k, x) => ({ k, x, v: 1 }); const list = mk('a', mk('b', mk('count', undefined)));
      const find = (n, k) => { for (; n !== undefined; n = n.x) if (n.k === k) return n; };
      const keys = ['count','a','b'];
      ${loopR("find(list, keys[i % 3]).v")}`),
  },
  "write: named property (no subscribers)": {
    "loop only": v(`${objs} ${loopW("k++")}`),
    "plain object": v(`${objs} ${loopW("objs[i & 15].count = ++k")}`),
    "prototype accessor (class)": v(`
      class S { constructor(i) { this.r = {count: i, a: 1, b: 2}; } get count() { return this.r.count; } set count(x) { this.r.count = x; } }
      const xs = Array.from({length:16}, (_, i) => new S(i));
      ${loopW("xs[i & 15].count = ++k")}`),
    "preact signal .value =": v(`
      const xs = Array.from({length:16}, (_, i) => env.P.signal(i));
      ${loopW("xs[i & 15].value = ++k")}`),
    "alien signal s(v)": v(`
      const xs = Array.from({length:16}, (_, i) => env.A.signal(i));
      ${loopW("xs[i & 15](++k)")}`),
    "Proxy, empty handler": v(`${objs}
      const xs = objs.map(o => new Proxy(o, {}));
      ${loopW("xs[i & 15].count = ++k")}`),
    "Proxy, set trap t[k]=v": v(`${objs}
      const h = { set(t, k, v) { t[k] = v; return true; } };
      const xs = objs.map(o => new Proxy(o, h));
      ${loopW("xs[i & 15].count = ++k")}`),
    "Proxy, set trap Reflect.set +receiver": v(`${objs}
      const h = { set(t, k, v, r) { return Reflect.set(t, k, v, r); } };
      const xs = objs.map(o => new Proxy(o, h));
      ${loopW("xs[i & 15].count = ++k")}`),
    "Proxy, realistic set trap": v(`${objs}
      let G = 0;
      class M { constructor(t) { this.t = t; this.n = undefined; this.v = 0; this.u = undefined; }
        set(t, k, v) { const old = t[k]; if (Object.is(old, v) && (old !== undefined || k in t)) return true;
          t[k] = v; if (this.n !== undefined) G++; this.v = ++G; if (this.u !== undefined) G++; return true; } }
      const xs = objs.map(o => new Proxy(o, new M(o)));
      ${loopW("xs[i & 15].count = ++k")}`),
    "valtio proxy (no listeners)": v(`${objs}
      const xs = objs.map(o => env.vproxy(o));
      ${loopW("xs[i & 15].count = ++k")}`),
  },
  "write: array index (no subscribers)": {
    "plain array": v(`const arr = Array.from({length:1024}, (_, i) => i);
      ${loopW("arr[(i * 7) & 1023] = ++k")}`),
    "Proxy(array), set trap t[k]=v": v(`const arr = Array.from({length:1024}, (_, i) => i);
      const p = new Proxy(arr, { set(t, k, v) { t[k] = v; return true; } });
      ${loopW("p[(i * 7) & 1023] = ++k")}`),
  },
};

const out = run(tests, { rounds: 15, ms: 4 });
print(out);
console.log(JSON.stringify(out));
