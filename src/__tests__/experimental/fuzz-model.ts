/**
 * Randomised check of the experimental core against a naive model.
 *
 * The model is a second, plain copy of the data. Every operation is applied
 * to both. After each delivery point the model recomputes, from scratch,
 * what every subscriber should have seen, and compares:
 *
 *  - completeness: a subscriber's last output equals a fresh evaluation
 *    (nothing is stale), and it ran if anything it read changed;
 *  - precision: it ran at most once, and only if something it read changed;
 *  - computed values are fresh at any time, also in the middle of a batch;
 *  - deep subscribers are called exactly when something at or below their
 *    target was written, and get correct (next, prev) snapshots;
 *  - snapshots equal the model, never alias live data, never change after
 *    delivery, and keep the identity of every untouched subtree.
 *
 * It has no access to the core's internals except the optional `_nodes`.
 */

export interface CoreApi {
  store<T extends object>(x: T): T;
  subscribe: (...args: any[]) => () => void;
  computed<T>(fn: () => T): () => T;
  batch<R>(fn: () => R): R;
  json<T>(x: T): T;
  flushSync(): void;
  setAutoBatch(on: boolean): void;
  watch?(notify: () => void): { track<R>(fn: () => R): R; stop(): void };
  _nodes?(x: any): number;
}

export interface FuzzOptions {
  seed: number;
  steps?: number;
  /** "auto": writes are delivered by flushSync() instead of synchronously. */
  mode?: "sync" | "auto";
  /** false: no computeds, so the final "no graph nodes left" check can run. */
  computeds?: boolean;
}

export interface FuzzStats {
  steps: number;
  writes: number;
  effectiveWrites: number;
  effectRuns: number;
  effectChecks: number;
  deepCalls: number;
  snapshots: number;
  sharedIdentityChecks: number;
  computedReads: number;
  thrown: number;
  objects: number;
}

type MObj = any; // a model object: plain object or array

type Prog =
  | { t: "path"; root: number; keys: string[] }
  | { t: "held"; obj: MObj; key: string }
  | { t: "has"; root: number; keys: string[]; key: string }
  | { t: "keys"; root: number; keys: string[] }
  | { t: "iter"; root: number; keys: string[]; how: string; field: string; arg: any; n: number }
  | { t: "comp"; i: number }
  | { t: "if"; c: Prog; a: Prog; b: Prog }
  | { t: "seq"; items: Prog[] }
  | { t: "throwIf"; c: Prog };

interface Entry {
  kind: "get" | "keys" | "iter" | "comp";
  obj: MObj;
  key: string;
  val: string;
}

interface Fx {
  id: number;
  prog: Prog;
  stop: () => void;
  alive: boolean;
  realRuns: number;
  realOut: string;
  checkedRuns: number;
  trace: Entry[];
  cur: string[];
  touched: boolean;
  /** Set for a `watch`-style subscriber: re-reads only when asked to. */
  retrack?: () => void;
  notified: number;
}

interface Comp {
  prog: Prog;
  read: () => string;
  execs: number;
}

interface Deep {
  id: number;
  target: MObj;
  snap: boolean;
  stop: () => void;
  alive: boolean;
  calls: number;
  checkedCalls: number;
  touched: boolean;
  next: any;
  prev: any;
  delivered: any;
}

class FuzzThrow extends Error {}
class ModelThrow extends Error {}
class BodyThrow extends Error {}

const isObj = (v: any): boolean => typeof v === "object" && v !== null;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (s: string): number => {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h;
};
const truthy = (s: string): boolean => (hash(s) & 1) === 1;

const OBJ_KEYS = ["a", "b", "c", "d"];
const ARR_KEYS = ["0", "1", "2", "3", "length"];
const PRIMS: any[] = [0, 1, 2, 3, "x", "y", true, false, null, undefined, NaN, -0];
const ITERS = [
  "map", "forEach", "filter", "find", "findIndex", "some", "every", "reduce",
  "forOf", "spread", "includes", "indexOf", "slice", "at", "concat", "destructure",
];

export function runFuzz(api: CoreApi, opts: FuzzOptions): FuzzStats {
  const steps = opts.steps ?? 250;
  const auto = opts.mode === "auto";
  const useComputeds = opts.computeds !== false;
  const rand = mulberry32(opts.seed);
  const int = (n: number): number => Math.floor(rand() * n);
  const pick = <T,>(a: T[]): T => a[int(a.length)];
  const chance = (p: number): boolean => rand() < p;

  const stats: FuzzStats = {
    steps: 0, writes: 0, effectiveWrites: 0, effectRuns: 0, effectChecks: 0, deepCalls: 0,
    snapshots: 0, sharedIdentityChecks: 0, computedReads: 0, thrown: 0, objects: 0,
  };
  const log: string[] = [];
  const note = (s: string): void => {
    log.push(s);
    if (log.length > 14) log.shift();
  };
  const fail = (what: string): never => {
    throw new Error(
      `fuzz seed=${opts.seed} mode=${auto ? "auto" : "sync"} step=${stats.steps}: ${what}\n  recent: ${log.join("\n          ")}`
    );
  };

  // ---- the two worlds -----------------------------------------------------
  const objs: MObj[] = []; // every model object ever made
  const ids = new Map<MObj, number>();
  const px = new Map<MObj, any>(); // model object → store proxy
  const pid = new WeakMap<object, number>(); // store proxy → id
  const twin = new Map<MObj, any>(); // model object → the raw object given to the store
  const raws = new WeakSet<object>(); // every raw object given to the store
  const mver = new Map<MObj, number>(); // bumped by every effective write
  const roots: MObj[] = [];
  const reg: any = api.store({}); // hands out a proxy for any raw object

  const ser = (v: any, real: boolean): string => {
    if (isObj(v)) {
      if (!real) return "#" + ids.get(v);
      const id = pid.get(v);
      return id === undefined ? "#raw-or-foreign-object" : "#" + id;
    }
    if (typeof v === "number" && Object.is(v, -0)) return "number:-0";
    return typeof v + ":" + String(v);
  };

  const register = (m: MObj, r: any): void => {
    const id = objs.length;
    objs.push(m);
    ids.set(m, id);
    mver.set(m, 0);
    twin.set(m, r);
    raws.add(r);
    reg["o" + id] = r;
    const p = reg["o" + id];
    if (p === r) fail("the store returned a raw object instead of a proxy");
    px.set(m, p);
    pid.set(p, id);
    stats.objects++;
  };

  /** A new value for both worlds: [model, real]. */
  const fresh = (depth: number): [any, any] => {
    const r = rand();
    if (depth <= 0 || r < 0.5) {
      const v = pick(PRIMS);
      return [v, v];
    }
    if (r < 0.75) {
      const m: any = {};
      const o: any = {};
      for (const k of OBJ_KEYS)
        if (chance(0.5)) {
          const [a, b] = fresh(depth - 1);
          m[k] = a;
          o[k] = b;
        }
      register(m, o);
      return [m, o];
    }
    const m: any[] = [];
    const o: any[] = [];
    const n = int(4);
    for (let i = 0; i < n; i++) {
      const [a, b] = fresh(depth - 1);
      m.push(a);
      o.push(b);
    }
    register(m, o);
    return [m, o];
  };

  const reach = (from: MObj): Set<MObj> => {
    const seen = new Set<MObj>([from]);
    const todo = [from];
    while (todo.length) {
      const o = todo.pop();
      for (const k of Object.keys(o)) {
        const v = o[k];
        if (isObj(v) && !seen.has(v)) {
          seen.add(v);
          todo.push(v);
        }
      }
    }
    return seen;
  };

  for (let i = 0; i < 2; i++) {
    const m: any = {};
    const o: any = {};
    for (const k of OBJ_KEYS) {
      const [a, b] = fresh(3);
      m[k] = a;
      o[k] = b;
    }
    const p = api.store(o);
    const id = objs.length;
    objs.push(m);
    ids.set(m, id);
    mver.set(m, 0);
    px.set(m, p);
    pid.set(p, id);
    roots.push(m);
  }

  const pickObj = (): MObj => {
    if (chance(0.8)) {
      const r = [...reach(pick(roots))];
      return pick(r);
    }
    return pick(objs);
  };
  /** A value to write: primitive, new tree, or an object that already exists. */
  const value = (): [any, any] => {
    const r = rand();
    if (r < 0.45) {
      const v = pick(PRIMS);
      return [v, v];
    }
    if (r < 0.7) return fresh(2);
    const m = pickObj();
    const raw = twin.get(m);
    // Hand the store a proxy most of the time, sometimes the raw object.
    return [m, raw !== undefined && chance(0.3) ? raw : px.get(m)];
  };

  // ---- programs -----------------------------------------------------------
  const randomPath = (): { root: number; keys: string[] } => {
    const root = int(roots.length);
    const keys: string[] = [];
    let cur: any = roots[root];
    const n = 1 + int(4);
    for (let i = 0; i < n; i++) {
      let k: string;
      if (isObj(cur) && chance(0.8)) {
        const own = Array.isArray(cur) ? [...Object.keys(cur), "length"] : Object.keys(cur);
        k = own.length ? pick(own) : pick(OBJ_KEYS);
      } else k = chance(0.5) ? pick(OBJ_KEYS) : pick(ARR_KEYS);
      keys.push(k);
      cur = isObj(cur) ? cur[k] : undefined;
    }
    return { root, keys };
  };
  /** A path that currently ends at an array, if one can be found. */
  const arrayPath = (): { root: number; keys: string[] } => {
    for (let tries = 0; tries < 8; tries++) {
      const p = randomPath();
      let cur: any = roots[p.root];
      const keys: string[] = [];
      for (const k of p.keys) {
        if (Array.isArray(cur)) break;
        if (!isObj(cur)) break;
        keys.push(k);
        cur = cur[k];
      }
      if (Array.isArray(cur)) return { root: p.root, keys };
    }
    return randomPath();
  };
  const randomProg = (depth: number, maxComp: number): Prog => {
    const r = rand();
    if (depth > 0 && r < 0.12)
      return { t: "if", c: randomProg(0, maxComp), a: randomProg(depth - 1, maxComp), b: randomProg(depth - 1, maxComp) };
    if (depth > 0 && r < 0.3)
      return { t: "seq", items: [randomProg(depth - 1, maxComp), randomProg(depth - 1, maxComp)] };
    if (r < 0.34 && depth > 0) return { t: "throwIf", c: randomProg(0, maxComp) };
    if (r < 0.44 && maxComp > 0) return { t: "comp", i: int(maxComp) };
    if (r < 0.52) return { t: "has", ...randomPath(), key: chance(0.5) ? pick(OBJ_KEYS) : pick(ARR_KEYS) };
    if (r < 0.6) return { t: "keys", ...randomPath() };
    if (r < 0.66) return { t: "held", obj: pickObj(), key: chance(0.5) ? pick(OBJ_KEYS) : pick(ARR_KEYS) };
    if (r < 0.84) {
      const how = pick(ITERS);
      const arg = chance(0.5) ? pick(PRIMS) : pickObj();
      return { t: "iter", ...arrayPath(), how, field: pick(OBJ_KEYS), arg, n: int(6) - 2 };
    }
    return { t: "path", ...randomPath() };
  };

  // Each evaluator must describe the same behaviour: one on the store, one on
  // the model, where it also records what was read.
  const evalReal = (p: Prog): string => {
    switch (p.t) {
      case "path":
        return ser(walkReal(px.get(roots[p.root]), p.keys), true);
      case "held":
        return ser(px.get(p.obj)[p.key], true);
      case "has": {
        const o = walkReal(px.get(roots[p.root]), p.keys);
        return "has:" + (isObj(o) ? p.key in o : "n/a");
      }
      case "keys": {
        const o = walkReal(px.get(roots[p.root]), p.keys);
        return "keys:" + (isObj(o) ? Object.keys(o).join() : "n/a");
      }
      case "iter": {
        const arr = walkReal(px.get(roots[p.root]), p.keys);
        if (!Array.isArray(arr)) return "noarr";
        const leaf = (e: any): string => (isObj(e) ? ser(e[p.field], true) : ser(e, true));
        const arg = isObj(p.arg) ? px.get(p.arg) : p.arg;
        return iterate(arr, p, leaf, (v) => ser(v, true), arg, px.get(roots[p.root]));
      }
      case "comp":
        return comps[p.i].read();
      case "if":
        return truthy(evalReal(p.c)) ? "T" + evalReal(p.a) : "F" + evalReal(p.b);
      case "seq":
        return p.items.map(evalReal).join("&");
      case "throwIf":
        if (truthy(evalReal(p.c))) throw new FuzzThrow("fuzz effect throws");
        return "ok";
    }
  };
  const walkReal = (start: any, keys: string[]): any => {
    let cur = start;
    for (const k of keys) {
      if (!isObj(cur)) return cur;
      cur = cur[k];
    }
    return cur;
  };

  const entryVal = (e: Entry): string => {
    const o = e.obj;
    switch (e.kind) {
      case "get":
        return (e.key in o ? "P" : "A") + ser(o[e.key], false);
      case "keys":
        return Object.keys(o).join();
      case "iter": {
        let s = o.length + ":";
        for (let i = 0; i < o.length; i++) s += (i in o ? ser(o[i], false) : "hole") + ",";
        return s;
      }
      case "comp":
        return modelComp(+e.key);
    }
  };
  const rec = (trace: Entry[], kind: Entry["kind"], obj: MObj, key: string): void => {
    const e: Entry = { kind, obj, key, val: "" };
    e.val = entryVal(e);
    trace.push(e);
  };
  const modelComp = (i: number): string => evalModel(comps[i].prog, []);
  const walkModel = (start: any, keys: string[], trace: Entry[]): any => {
    let cur = start;
    for (const k of keys) {
      if (!isObj(cur)) return cur;
      rec(trace, "get", cur, k);
      cur = cur[k];
    }
    return cur;
  };
  const evalModel = (p: Prog, trace: Entry[]): string => {
    switch (p.t) {
      case "path":
        return ser(walkModel(roots[p.root], p.keys, trace), false);
      case "held":
        rec(trace, "get", p.obj, p.key);
        return ser(p.obj[p.key], false);
      case "has": {
        const o = walkModel(roots[p.root], p.keys, trace);
        if (!isObj(o)) return "has:n/a";
        rec(trace, "get", o, p.key);
        return "has:" + (p.key in o);
      }
      case "keys": {
        const o = walkModel(roots[p.root], p.keys, trace);
        if (!isObj(o)) return "keys:n/a";
        rec(trace, Array.isArray(o) ? "iter" : "keys", o, "");
        return "keys:" + Object.keys(o).join();
      }
      case "iter": {
        const arr = walkModel(roots[p.root], p.keys, trace);
        if (!Array.isArray(arr)) return "noarr";
        const leaf = (e: any): string => {
          if (!isObj(e)) return ser(e, false);
          rec(trace, "get", e, p.field);
          return ser(e[p.field], false);
        };
        if (p.how === "at") {
          // The one reader here that depends on a single slot, not the contents.
          if (p.n < 0) rec(trace, "get", arr, "length");
          rec(trace, "get", arr, String(p.n < 0 ? arr.length + p.n : p.n));
        } else rec(trace, "iter", arr, "");
        if (p.how === "concat") {
          const other = walkModel(roots[p.root], ["a"], trace);
          if (Array.isArray(other)) rec(trace, "iter", other, "");
        }
        return iterate(arr, p, leaf, (v) => ser(v, false), p.arg, roots[p.root]);
      }
      case "comp":
        rec(trace, "comp", undefined, String(p.i));
        return modelComp(p.i);
      case "if":
        return truthy(evalModel(p.c, trace)) ? "T" + evalModel(p.a, trace) : "F" + evalModel(p.b, trace);
      case "seq":
        return p.items.map((q) => evalModel(q, trace)).join("&");
      case "throwIf":
        if (truthy(evalModel(p.c, trace))) throw new ModelThrow();
        return "ok";
    }
  };
  /** The array readers, written once and run on either world. */
  const iterate = (
    arr: any[],
    p: Extract<Prog, { t: "iter" }>,
    leaf: (e: any) => string,
    s: (v: any) => string,
    arg: any,
    root: any
  ): string => {
    switch (p.how) {
      case "map":
        return arr.map(leaf).join("|");
      case "forEach": {
        let out = "";
        arr.forEach((e, i) => (out += i + "=" + leaf(e) + ";"));
        return out;
      }
      case "filter":
        return arr.filter((e) => truthy(leaf(e))).map(s).join("|");
      case "find":
        return s(arr.find((e) => truthy(leaf(e))));
      case "findIndex":
        return String(arr.findIndex((e) => truthy(leaf(e))));
      case "some":
        return String(arr.some((e) => truthy(leaf(e))));
      case "every":
        return String(arr.every((e) => truthy(leaf(e))));
      case "reduce":
        return arr.reduce((acc, e) => acc + leaf(e) + ";", "");
      case "forOf": {
        let out = "";
        for (const e of arr) out += leaf(e) + ";";
        return out;
      }
      case "spread":
        return [...arr].map(s).join("|");
      case "destructure": {
        const [x, y] = arr;
        return s(x) + "," + s(y);
      }
      case "includes":
        return String(arr.includes(arg));
      case "indexOf":
        return String(arr.indexOf(arg));
      case "slice":
        return arr.slice(p.n, p.n + 2).map(s).join("|");
      case "at":
        return s(arr.at(p.n));
      case "concat": {
        const other = isObj(root) ? root.a : undefined;
        return (Array.isArray(other) ? arr.concat(other) : arr.concat([1])).map(s).join("|");
      }
    }
    return "?";
  };

  // ---- subscribers --------------------------------------------------------
  const fxs: Fx[] = [];
  const comps: Comp[] = [];
  const deeps: Deep[] = [];
  let fxIds = 0;

  const modelRun = (fx: Fx): string => {
    const trace: Entry[] = [];
    let out: string;
    try {
      out = evalModel(fx.prog, trace);
    } catch (e) {
      if (!(e instanceof ModelThrow)) throw e;
      out = "THROW";
    }
    fx.trace = trace;
    fx.cur = trace.map((e) => e.val);
    return out;
  };

  const addEffect = (): void => {
    const fx: Fx = {
      id: fxIds++, prog: randomProg(2, comps.length), stop: () => {}, alive: true,
      realRuns: 0, realOut: "", checkedRuns: 0, trace: [], cur: [], touched: false, notified: 0,
    };
    if (api.watch && chance(0.2)) {
      // The renderer shape: told about a change now, reads again later.
      fx.prog = stripThrows(fx.prog);
      const w = api.watch(() => {
        fx.notified++;
      });
      fx.retrack = () =>
        w.track(() => {
          fx.realOut = evalReal(fx.prog);
        });
      fx.stop = () => w.stop();
      const want = modelRun(fx);
      note(`+watch ${fx.id}`);
      fx.retrack();
      if (fx.realOut !== want) fail(`watch ${fx.id} first read: got ${fx.realOut}, model ${want}`);
      stats.effectRuns++;
      fxs.push(fx);
      return;
    }
    const expected = modelRun(fx);
    note(`+effect ${fx.id} ${JSON.stringify(fx.prog, (k, v) => (k === "obj" || (k === "arg" && isObj(v)) ? "#" + ids.get(v) : v))}`);
    try {
      fx.stop = api.subscribe(() => {
        fx.realRuns++;
        fx.realOut = "THROW";
        fx.realOut = evalReal(fx.prog);
      });
    } catch (e) {
      if (!(e instanceof FuzzThrow)) throw e;
      if (expected !== "THROW") fail(`effect ${fx.id} threw on its first run but the model did not`);
      stats.thrown++;
      return; // not subscribed
    }
    if (expected === "THROW") fail(`effect ${fx.id} should have thrown on its first run`);
    if (fx.realOut !== expected) fail(`effect ${fx.id} first run: got ${fx.realOut}, model ${expected}`);
    fx.checkedRuns = fx.realRuns;
    if (fx.realRuns !== 1) fail(`effect ${fx.id} ran ${fx.realRuns} times at creation`);
    stats.effectRuns++;
    fxs.push(fx);
  };

  const stripThrows = (p: Prog): Prog =>
    p.t === "throwIf"
      ? stripThrows(p.c)
      : p.t === "if"
        ? { ...p, c: stripThrows(p.c), a: stripThrows(p.a), b: stripThrows(p.b) }
        : p.t === "seq"
          ? { ...p, items: p.items.map(stripThrows) }
          : p;

  const addComputed = (): void => {
    const c: Comp = { prog: randomProg(1, comps.length), read: () => "", execs: 0 };
    // Computeds stay pure: no throwing programs.
    c.prog = stripThrows(c.prog);
    c.read = api.computed(() => {
      c.execs++;
      return evalReal(c.prog);
    });
    comps.push(c);
    note(`+computed ${comps.length - 1}`);
  };

  const checkComputed = (i: number): void => {
    const c = comps[i];
    const got = c.read();
    const want = modelComp(i);
    stats.computedReads++;
    if (got !== want) fail(`computed ${i} is stale: got ${got}, model ${want}`);
    const execs = c.execs;
    if (c.read() !== got || c.execs !== execs) fail(`computed ${i} recomputed with nothing changed`);
  };

  /** Deep copy of the model that keeps cycles and shared objects. */
  const cloneModel = (x: any, seen = new Map<any, any>()): any => {
    if (!isObj(x)) return x;
    if (seen.has(x)) return seen.get(x);
    const out: any = Array.isArray(x) ? new Array(x.length) : {};
    seen.set(x, out);
    if (Array.isArray(x)) for (let i = 0; i < x.length; i++) out[i] = cloneModel(x[i], seen);
    else for (const k of Object.keys(x)) out[k] = cloneModel(x[k], seen);
    return out;
  };

  /** Is `snap` the same graph as `model`? Returns model object → snapshot object. */
  const iso = (snap: any, model: any, what: string): Map<any, any> => {
    const m2s = new Map<any, any>();
    const s2m = new Map<any, any>();
    const go = (s: any, m: any, path: string): void => {
      if (!isObj(m)) {
        if (!Object.is(s, m)) fail(`${what}: at ${path} got ${ser(s, true)}, model ${ser(m, false)}`);
        return;
      }
      if (!isObj(s)) fail(`${what}: at ${path} got a primitive, model has an object`);
      if (pid.has(s)) fail(`${what}: at ${path} the snapshot holds a live store proxy`);
      if (raws.has(s)) fail(`${what}: at ${path} the snapshot holds the store's own raw object`);
      if (m2s.has(m) || s2m.has(s)) {
        if (m2s.get(m) !== s || s2m.get(s) !== m) fail(`${what}: at ${path} sharing differs from the model`);
        return;
      }
      m2s.set(m, s);
      s2m.set(s, m);
      if (Array.isArray(m) !== Array.isArray(s)) fail(`${what}: at ${path} array/object mismatch`);
      if (Array.isArray(m)) {
        if (s.length !== m.length) fail(`${what}: at ${path} length ${s.length}, model ${m.length}`);
        for (let i = 0; i < m.length; i++) go(s[i], m[i], path + "[" + i + "]");
      } else {
        const mk = Object.keys(m);
        const sk = Object.keys(s);
        if (mk.join() !== sk.join()) fail(`${what}: at ${path} keys ${sk.join()}, model ${mk.join()}`);
        for (const k of mk) go(s[k], m[k], path + "." + k);
      }
    };
    go(snap, model, "$");
    return m2s;
  };

  /** Last snapshot object seen for a model object, with the state it showed. */
  const lastImage = new Map<MObj, { img: any; sig: string }>();
  const history: { snap: any; frozen: any; what: string }[] = [];
  const checkSnapshot = (target: MObj, snap: any, what: string): void => {
    stats.snapshots++;
    const map = iso(snap, target, what);
    for (const [m, img] of map) {
      const sig = [...reach(m)].map((o) => ids.get(o) + ":" + mver.get(o)).sort().join();
      const last = lastImage.get(m);
      if (last !== undefined && last.sig === sig) {
        stats.sharedIdentityChecks++;
        if (last.img !== img)
          fail(`${what}: object #${ids.get(m)} did not change but its snapshot is a new object`);
      }
      lastImage.set(m, { img, sig });
    }
    history.push({ snap, frozen: cloneModel(target), what });
    if (history.length > 6) history.shift();
    // A delivered snapshot never changes afterwards.
    const old = pick(history);
    iso(old.snap, old.frozen, `earlier snapshot (${old.what})`);
  };

  const addDeep = (): void => {
    const target = pickObj();
    const d: Deep = {
      id: fxIds++, target, snap: chance(0.7), stop: () => {}, alive: true,
      calls: 0, checkedCalls: 0, touched: false, next: undefined, prev: undefined, delivered: undefined,
    };
    note(`+deep ${d.id} on #${ids.get(target)} snap=${d.snap}`);
    d.stop = d.snap
      ? api.subscribe(px.get(target), (next: any, prev: any) => {
          d.calls++;
          d.next = next;
          d.prev = prev;
        })
      : api.subscribe(px.get(target), () => {
          d.calls++;
        });
    if (d.calls !== 1) fail(`deep ${d.id} was called ${d.calls} times at creation`);
    d.checkedCalls = 1;
    stats.deepCalls++;
    if (d.snap) {
      if (d.next !== d.prev) fail(`deep ${d.id}: first call should pass the same snapshot twice`);
      checkSnapshot(target, d.next, `deep ${d.id} first`);
      d.delivered = d.next;
    }
    deeps.push(d);
  };

  // ---- writes -------------------------------------------------------------
  const shallow = (o: MObj): string => {
    let s = Array.isArray(o) ? "L" + o.length + ":" : "";
    for (const k of Object.keys(o)) s += k + "=" + ser(o[k], false) + ",";
    return s;
  };

  /** Apply one write to both worlds and tell the bookkeeping what it touched. */
  const write = (
    target: MObj,
    what: string,
    onModel: (m: any) => any,
    onReal: (p: any) => any,
    errors: unknown[]
  ): void => {
    stats.writes++;
    note(`#${ids.get(target)}.${what}`);
    // Who can see this object now (before the write changes what is below it)?
    const watchers = deeps.filter((d) => d.alive && reach(d.target).has(target));
    const before = shallow(target);
    const a = onModel(target);
    let b: any;
    try {
      b = onReal(px.get(target));
    } catch (e) {
      if (!(e instanceof FuzzThrow)) throw e;
      errors.push(e);
      b = e;
    }
    if (!(b instanceof FuzzThrow)) {
      const sa = isObj(a) ? (Array.isArray(a) && a !== target && !ids.has(a) ? a.map((v) => ser(v, false)).join() : ser(a, false)) : ser(a, false);
      const sb = isObj(b) ? (Array.isArray(b) && !pid.has(b) ? b.map((v: any) => ser(v, true)).join() : ser(b, true)) : ser(b, true);
      if (sa !== sb) fail(`${what} returned ${sb}, model ${sa}`);
    }
    if (shallow(target) !== before) {
      stats.effectiveWrites++;
      mver.set(target, mver.get(target)! + 1);
      for (const d of watchers) d.touched = true;
    }
    // Anything a subscriber read that differs from the step before counts as touched.
    for (const fx of fxs) {
      if (!fx.alive) continue;
      for (let i = 0; i < fx.trace.length; i++) {
        const v = entryVal(fx.trace[i]);
        if (v !== fx.cur[i]) {
          fx.cur[i] = v;
          fx.touched = true;
        }
      }
    }
  };

  const rank = (v: any, real: boolean): number => {
    if (isObj(v)) {
      const id = real ? pid.get(v) : ids.get(v);
      if (id === undefined) fail("sort comparator received an object that is not a store proxy");
      return 1000 + id!;
    }
    return PRIMS.findIndex((p) => Object.is(p, v));
  };

  const randomWrite = (errors: unknown[]): void => {
    const target = pickObj();
    if (!Array.isArray(target)) {
      const k = pick(OBJ_KEYS);
      if (chance(0.2)) {
        write(target, `delete ${k}`, (m) => delete m[k], (p) => delete p[k], errors);
        return;
      }
      const [mv, rv] = value();
      write(target, `${k} = ${ser(mv, false)}`, (m) => void (m[k] = mv), (p) => void (p[k] = rv), errors);
      return;
    }
    const len = target.length;
    const vals = (n: number): [any[], any[]] => {
      const ms: any[] = [];
      const rs: any[] = [];
      for (let i = 0; i < n; i++) {
        const [a, b] = value();
        ms.push(a);
        rs.push(b);
      }
      return [ms, rs];
    };
    const r = int(14);
    switch (r) {
      case 0:
      case 1: {
        const i = int(len + 2);
        const [mv, rv] = value();
        write(target, `[${i}] = ${ser(mv, false)}`, (m) => void (m[i] = mv), (p) => void (p[i] = rv), errors);
        break;
      }
      case 2:
      case 3: {
        const [ms, rs] = vals(int(3));
        write(target, `push(${ms.length})`, (m) => m.push(...ms), (p) => p.push(...rs), errors);
        break;
      }
      case 4:
        write(target, "pop()", (m) => m.pop(), (p) => p.pop(), errors);
        break;
      case 5:
        write(target, "shift()", (m) => m.shift(), (p) => p.shift(), errors);
        break;
      case 6: {
        const [ms, rs] = vals(int(3));
        write(target, `unshift(${ms.length})`, (m) => m.unshift(...ms), (p) => p.unshift(...rs), errors);
        break;
      }
      case 7:
      case 8: {
        const start = int(len + 1);
        const del = int(3);
        const [ms, rs] = vals(int(3));
        write(target, `splice(${start},${del},+${ms.length})`, (m) => m.splice(start, del, ...ms), (p) => p.splice(start, del, ...rs), errors);
        break;
      }
      case 9:
        write(target, "sort()", (m) => m.sort((x: any, y: any) => rank(x, false) - rank(y, false)), (p) => p.sort((x: any, y: any) => rank(x, true) - rank(y, true)), errors);
        break;
      case 10:
        write(target, "reverse()", (m) => m.reverse(), (p) => p.reverse(), errors);
        break;
      case 11: {
        const n = int(len + 3);
        write(target, `length = ${n}`, (m) => void (m.length = n), (p) => void (p.length = n), errors);
        break;
      }
      case 12: {
        const [mv, rv] = value();
        const s = int(len + 1);
        const e = s + int(3);
        write(target, `fill(${ser(mv, false)},${s},${e})`, (m) => m.fill(mv, s, e), (p) => p.fill(rv, s, e), errors);
        break;
      }
      default: {
        if (chance(0.5)) {
          const i = int(len + 1);
          write(target, `delete [${i}]`, (m) => delete m[i], (p) => delete p[i], errors);
        } else {
          const t = int(len + 1);
          const s = int(len + 1);
          write(target, `copyWithin(${t},${s})`, (m) => m.copyWithin(t, s), (p) => p.copyWithin(t, s), errors);
        }
      }
    }
  };

  // ---- the check after every delivery ---------------------------------------
  const verify = (batched: boolean, errors: unknown[]): void => {
    let expectThrow = false;
    for (const fx of fxs) {
      if (!fx.alive) continue;
      stats.effectChecks++;
      if (fx.retrack) {
        fx.realRuns = fx.notified; // one notification stands for one run
        if (fx.notified - fx.checkedRuns === 1) fx.retrack();
      }
      const ran = fx.realRuns - fx.checkedRuns;
      const changed = fx.trace.some((e) => entryVal(e) !== e.val);
      if (ran > 1) fail(`effect ${fx.id} ran ${ran} times for one delivery`);
      if (changed && ran === 0) fail(`effect ${fx.id} did not run although something it read changed`);
      if (ran === 1 && !changed && !(batched && fx.touched))
        fail(`effect ${fx.id} ran although nothing it read changed`);
      if (ran === 1) {
        stats.effectRuns++;
        const expected = modelRun(fx);
        if (expected === "THROW") expectThrow = true;
        if (fx.realOut !== expected) fail(`effect ${fx.id}: got ${fx.realOut}, model ${expected}`);
      } else {
        // Recompute everything and compare: its last output must still be true.
        let now: string;
        try {
          now = evalModel(fx.prog, []);
        } catch (e) {
          if (!(e instanceof ModelThrow)) throw e;
          now = "THROW";
        }
        if (now !== fx.realOut) fail(`effect ${fx.id} is stale: shows ${fx.realOut}, model ${now}`);
      }
      fx.checkedRuns = fx.realRuns;
      fx.touched = false;
      fx.cur = fx.trace.map((e) => e.val);
    }
    if (expectThrow !== errors.length > 0)
      fail(expectThrow ? "a subscriber threw but the write did not rethrow" : "the write threw but no subscriber should have");
    if (errors.length) stats.thrown++;
    for (const d of deeps) {
      if (!d.alive) continue;
      const called = d.calls - d.checkedCalls;
      if (called > 1) fail(`deep ${d.id} was called ${called} times for one delivery`);
      if (d.touched && called === 0) fail(`deep ${d.id} was not called although its subtree was written`);
      if (!d.touched && called === 1) fail(`deep ${d.id} was called although nothing below it was written`);
      if (called === 1) {
        stats.deepCalls++;
        if (d.snap) {
          if (d.prev !== d.delivered) fail(`deep ${d.id}: prev is not the snapshot it was given last time`);
          checkSnapshot(d.target, d.next, `deep ${d.id}`);
          d.delivered = d.next;
        }
      }
      d.checkedCalls = d.calls;
      d.touched = false;
    }
    if (comps.length && chance(0.5)) checkComputed(int(comps.length));
  };

  const jsonCheck = (): void => {
    const target = pickObj();
    note(`json #${ids.get(target)}`);
    const a = api.json(px.get(target));
    checkSnapshot(target, a, `json(#${ids.get(target)})`);
    if (api.json(px.get(target)) !== a) fail("json() returned a new object with nothing changed");
  };

  // ---- run ----------------------------------------------------------------
  if (auto) api.setAutoBatch(true);
  try {
    for (let i = 0; i < 3; i++) addEffect();
    for (stats.steps = 1; stats.steps <= steps; stats.steps++) {
      const r = rand();
      const errors: unknown[] = [];
      let batched = auto;
      const deliver = (fn: () => void): void => {
        try {
          fn();
        } catch (e) {
          if (!(e instanceof FuzzThrow)) throw e;
          errors.push(e);
        }
      };
      if (r < 0.45) {
        randomWrite(errors);
        if (auto) deliver(() => api.flushSync());
      } else if (r < 0.62) {
        batched = true;
        note("batch {");
        const inner: unknown[] = [];
        const body = (): void => {
          const n = 2 + int(5);
          for (let i = 0; i < n; i++) {
            const before = fxs.reduce((c, f) => c + f.realRuns + f.notified, 0) + deeps.reduce((c, d) => c + d.calls, 0);
            if (!auto && chance(0.2))
              api.batch(() => {
                randomWrite(inner);
                randomWrite(inner);
              });
            else randomWrite(inner);
            // Reads are never stale, also half-way through.
            if (comps.length && chance(0.25)) checkComputed(int(comps.length));
            if (chance(0.1)) jsonCheck();
            if (fxs.reduce((c, f) => c + f.realRuns + f.notified, 0) + deeps.reduce((c, d) => c + d.calls, 0) !== before)
              fail("a subscriber ran in the middle of a batch");
            if (chance(0.06) && fxs.length < 14) addEffect();
            if (chance(0.04) && deeps.filter((d) => d.alive).length < 6) addDeep();
          }
        };
        if (auto) {
          body();
          deliver(() => api.flushSync());
        } else if (chance(0.15)) {
          // A batch whose body throws keeps its writes and still delivers.
          try {
            api.batch(() => {
              body();
              throw new BodyThrow();
            });
            fail("batch swallowed the error thrown by its body");
          } catch (e) {
            if (e instanceof FuzzThrow) errors.push(e);
            else if (!(e instanceof BodyThrow)) throw e;
          }
        } else deliver(() => api.batch(body));
        if (inner.length) fail("a write inside a batch delivered to a subscriber");
        note("}");
      } else if (r < 0.72) {
        if (fxs.filter((f) => f.alive).length < 14) addEffect();
      } else if (r < 0.77) {
        const live = fxs.filter((f) => f.alive);
        if (live.length) {
          const fx = pick(live);
          note(`-effect ${fx.id}`);
          fx.stop();
          fx.alive = false;
        }
      } else if (r < 0.81) {
        if (useComputeds && comps.length < 7) addComputed();
      } else if (r < 0.86) {
        if (deeps.filter((d) => d.alive).length < 6) addDeep();
      } else if (r < 0.89) {
        const live = deeps.filter((d) => d.alive);
        if (live.length) {
          const d = pick(live);
          note(`-deep ${d.id}`);
          d.stop();
          d.alive = false;
        }
      } else if (r < 0.96) jsonCheck();
      else if (comps.length) checkComputed(int(comps.length));
      if (auto) deliver(() => api.flushSync());
      verify(batched, errors);
    }
    // Stopped subscribers stay stopped, and nothing is left behind.
    for (const fx of fxs) {
      if (fx.alive) fx.stop();
      fx.alive = false;
    }
    for (const d of deeps) {
      if (d.alive) d.stop();
      d.alive = false;
    }
    const count = (): number =>
      fxs.reduce((n, f) => n + f.realRuns + f.notified, 0) + deeps.reduce((n, d) => n + d.calls, 0);
    const runs = count();
    for (let i = 0; i < 10; i++) randomWrite([]);
    if (auto) api.flushSync();
    if (count() !== runs)
      fail("a stopped subscriber ran");
    // A computed that was read keeps its sources linked, so only check without them.
    if (api._nodes && !comps.length)
      for (const m of objs)
        if (api._nodes(px.get(m)) !== 0)
          fail(`object #${ids.get(m)} still carries graph nodes after every subscriber stopped`);
    for (let i = 0; i < comps.length; i++) checkComputed(i);
  } finally {
    if (auto) {
      try {
        api.flushSync();
      } catch {
        /* a failing run may leave a throwing subscriber behind */
      }
      api.setAutoBatch(false);
    }
  }
  return stats;
}
