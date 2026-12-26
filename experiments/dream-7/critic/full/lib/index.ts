// The prototype with the missing pieces, only to weigh them (REPORT.md, "honest size"). Each piece has a flag: size.cjs sets it.
declare const __SMALL__: boolean, __COMPUTED__: boolean, __SUBSCRIBE__: boolean, __JSON__: boolean, __FAST__: boolean, __KEYS__: boolean;
export interface Cell { r?: Set<Reader>; v: number }
export interface Reader { run(): void; on: Set<Cell>; all?: Node | 1; b?: any }
export interface Node extends Cell { c?: Map<any, Cell>; o: any; p: any; r?: Set<Reader>; v: number; s?: any; d?: any; up?: Set<Node>; all?: Set<Reader>; b?: any; top?: any }
// Two copies of the library on one page share this
const fresh = () => ({ n: new WeakMap<object, Node>(), r: null as Reader | null, v: 0, open: 0, late: new Set<Reader>() });
export const G: ReturnType<typeof fresh> = __SMALL__ ? ((globalThis as any)[Symbol.for("jods.7")] ||= fresh()) : fresh();
const nodes = G.n;
export const CV = Symbol.for("jods.cv");

export const isPlain = (value: any) => {
  if (!value || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return !proto || proto === Object.prototype || Array.isArray(value);
};
export const raw = (value: any) => (value && typeof value === "object" && nodes.get(value)?.o) || value;
export const nodeOf = (value: any): Node => {
  let node = nodes.get(value);
  if (!node) {
    node = { o: value, p: null, v: 0 };
    node.p = new Proxy(value, handler);
    nodes.set(value, node);
    nodes.set(node.p, node);
  }
  return node;
};
const wrap = (value: any) => (isPlain(value) && !Object.isFrozen(value) ? nodeOf(value).p : value);
// __KEYS__: who reads one key of an object hears only of that key. A list stays one thing.
const ALL = 0, KEYS = 1;
const listen = (cell: Cell) => {
  if (G.r && !G.r.on.has(cell)) {
    G.r.on.add(cell);
    (cell.r ||= new Set()).add(G.r);
  }
};
export const track = (node: Node, key: any = ALL) => {
  if (!__KEYS__) return listen(node);
  if (!G.r) return;
  if (Array.isArray(node.o)) key = ALL;
  let cell = (node.c ||= new Map()).get(key);
  if (!cell) node.c.set(key, (cell = { v: 0 }));
  listen(cell);
};
const above = (node: Node, tell: Set<Reader>, seen: Set<Node>) => {
  if (seen.has(node)) return;
  seen.add(node);
  node.d = 1;
  node.all?.forEach((one) => tell.add(one));
  node.up?.forEach((one) => above(one, tell, seen));
};
export const runAll = (tell: Iterable<Reader>) => {
  if (!__SUBSCRIBE__) {
    for (const one of [...tell]) one.run();
    return;
  }
  let error: any;
  for (const one of [...tell])
    try {
      one.run();
    } catch (e) {
      error ||= [e];
    }
  if (error) throw error[0];
};
export const changed = (node: Node, key?: any, keys?: any) => {
  node.v = ++G.v;
  if (__FAST__ || __KEYS__) {
    const tell = new Set(node.r);
    if (__KEYS__) node.c?.forEach((cell, at) => {
      if (key !== undefined && at !== key && at !== ALL && !(keys && at === KEYS)) return;
      cell.v = G.v;
      cell.r?.forEach((one) => tell.add(one));
    });
    above(node, tell, new Set());
    runAll(tell);
  } else if (node.r) runAll(node.r);
};
const thaw = (value: any): any =>
  !origin.has(value) ? value : Array.isArray(value) ? value.map(thaw) : Object.fromEntries(Object.entries(value).map(([k, v]) => [k, thaw(v)]));
const clean = (value: any) => {
  value = raw(value);
  if (__JSON__) value = thaw(value);
  if (isPlain(value) && !nodes.has(value) && !Object.isFrozen(value)) {
    nodeOf(value);
    for (const key of Object.keys(value)) {
      const own = Object.getOwnPropertyDescriptor(value, key)!;
      const { get, set } = own;
      if (__COMPUTED__ && get)
        Object.defineProperty(value, key, { value: Object.assign(function (this: any) { return get.call(this); }, { [CV]: true, set }), writable: true, enumerable: true, configurable: true });
      if (own.writable && Object(own.value) === own.value) value[key] = clean(own.value);
    }
  }
  return value;
};
const finds = /^(indexOf|lastIndexOf|includes)$/;
const changes = /^(push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin)$/;
const handler: ProxyHandler<any> = {
  get(o, key, self) {
    const node = nodes.get(o)!;
    if (__SUBSCRIBE__ && node.top && key in api && !(key in o)) return (...args: any[]) => (api as any)[key](node, ...args);
    const value = Reflect.get(o, key, self);
    if (typeof key === "symbol") return Array.isArray(o) ? (track(node), value) : value;
    if (typeof value === "function" && Array.isArray(o)) {
      if (changes.test(key as string))
        return (...args: any[]) => {
          const out = value.apply(o, args.map(clean));
          changed(node);
          return out === o ? self : wrap(out);
        };
      if (finds.test(key as string)) {
        track(node);
        return (what: any, ...more: any[]) => value.call(o, raw(what), ...more);
      }
    }
    track(node, key);
    if (__COMPUTED__ && value?.[CV]) return value.call(self);
    return wrap(value);
  },
  set(o, key, value, self) {
    const own = Object.getOwnPropertyDescriptor(o, key);
    value = clean(value);
    if (own?.set) return Reflect.set(o, key, value, self);
    if (__COMPUTED__ && own?.value?.[CV] && !value?.[CV]) return !!own.value.set && (own.value.set.call(self, value), true);
    if (own && Object.is(own.value, value)) return true;
    if (!Reflect.set(o, key, value)) return false;
    changed(nodes.get(o)!, Array.isArray(o) ? undefined : key, !own);
    return true;
  },
  deleteProperty(o, key) {
    if (key in o) {
      delete o[key];
      changed(nodes.get(o)!, Array.isArray(o) ? undefined : key, 1);
    }
    return true;
  },
  has: (o, key) => (track(nodes.get(o)!, KEYS), key in o),
  ownKeys: (o) => (track(nodes.get(o)!, KEYS), Reflect.ownKeys(o)),
};
if (__SMALL__) handler.getOwnPropertyDescriptor = (o, key) => (track(nodes.get(o)!, KEYS), Reflect.getOwnPropertyDescriptor(o, key));

export function watch<T>(one: Reader | null, fn: () => T): T {
  const before = G.r;
  if (one) stop(one);
  G.r = one;
  try {
    return fn();
  } finally {
    G.r = before;
  }
}
export const stop = (one: Reader) => {
  for (const node of one.on) node.r!.delete(one);
  one.on.clear();
  if (__FAST__) (one.all as Node)?.all?.delete(one);
};
const everything = (node: Node, one: Reader) => {
  if (__FAST__) {
    snapshot(node.o); // so that all below know what is above them
    ((one.all = node).all ||= new Set()).add(one);
  } else {
    const before = G.r;
    G.r = one;
    snapshot(node.o);
    G.r = before;
  }
};
const api = {
  getState: (node: Node) => (G.r && (G.r.all ? everything(node, G.r) : snapshot(node.o)), { ...node.o }),
  toJSON: (node: Node) => api.getState(node),
  subscribe(node: Node, fn: () => void, { skipInitialCall = false } = {}) {
    let off = false;
    const one: Reader = { on: new Set(), run: () => { if (!off && !one.b) G.open ? G.late.add(one) : go(); } };
    const go = () => {
      one.b = 1;
      try {
        watch(one, fn);
      } finally {
        if (!one.on.size && !off) everything(node, one);
        one.b = 0;
      }
    };
    if (skipInitialCall) everything(node, one);
    else go();
    return () => ((off = true), stop(one));
  },
};
export const begin = () => void G.open++;
export const end = () => {
  if (--G.open) return;
  const all = [...G.late];
  G.late.clear();
  runAll(all);
};
export const isOpen = () => G.open > 0;
export const store = <T extends object>(state: T): T => {
  const node = nodeOf(clean(state));
  if (__SUBSCRIBE__) node.top = 1;
  return node.p;
};
export function computed<T>(fn: () => T): () => T {
  const own: Reader = { run() {}, on: new Set() };
  let at = -1;
  let value: T;
  let error: any;
  const out = function (this: any) {
    let old = at < 0;
    for (const node of own.on) old ||= node.v > at;
    if (old) {
      const before = G.r, mine: Reader = (G.r = { run() {}, on: new Set() });
      error = 0;
      if (__COMPUTED__) at = G.v;
      try {
        value = fn.call(this);
        if (!__COMPUTED__) (at = G.v), (own.on = mine.on);
      } catch (e) {
        if (!__COMPUTED__) throw e;
        error = [e];
      } finally {
        G.r = before;
        if (__COMPUTED__) own.on = mine.on;
        for (const node of own.on) node.r!.delete(mine);
      }
    }
    own.on.forEach(listen);
    if (__COMPUTED__ && error) throw error[0];
    return value;
  };
  return __COMPUTED__ ? Object.assign(out, { [CV]: true }) : out;
}
export function later<T extends object>(state: T, fn: () => void) {
  // The prototype's onUpdate(): once in a microtask. For undo
  let waits = false, off = false;
  const node = nodeOf(raw(state));
  const go = () => {
    waits = false;
    if (off) return;
    if (!__FAST__) watch(one, () => snapshot(node.o));
    fn();
  };
  const one: Reader = { on: new Set(), run: () => waits || ((waits = true), queueMicrotask(go)) };
  if (__FAST__) everything(node, one);
  else watch(one, () => snapshot(node.o));
  return () => ((off = true), stop(one));
}
export const onUpdate = (state: any, fn: () => void) => (__SUBSCRIBE__ ? state.subscribe(fn) : later(state, fn));

const origin = new WeakMap<object, any>();
export const snapshot = (value: any): any => {
  if (!isPlain(value) || Object.isFrozen(value)) return value;
  const node = nodeOf(value);
  if (__FAST__ && (!G.r || G.r.all)) {
    if (node.s && !node.d) return node.s;
  } else track(node);
  if (__JSON__ && node.b) return node.b; // it is inside of itself
  const list = Array.isArray(value);
  const copy: any = list ? [] : {};
  if (__JSON__) node.b = copy;
  const keys = Object.keys(value);
  const { s } = node, was = s && Object.keys(s);
  let same = s && was.length === keys.length && (!__JSON__ || !list || s.length === value.length);
  keys.forEach((key, i) => {
    const inner = raw(value[key]);
    copy[key] = snapshot(inner);
    if (__FAST__ && isPlain(inner)) (nodeOf(inner).up ||= new Set()).add(node);
    same &&= Object.is(copy[key], s[key]) && (!__JSON__ || was[i] === key);
  });
  if (__JSON__) {
    node.b = 0;
    if (list) copy.length = value.length;
  }
  if (__FAST__) node.d = 0;
  if (same) return s;
  origin.set(copy, value);
  return (node.s = Object.freeze(copy));
};
export const same = (a: any, b: any, seen = new Set()): boolean => {
  if (Object.is(a, b) || !isPlain(a) || !isPlain(b)) return Object.is(a, b);
  if (__JSON__) {
    if (seen.has(a)) return true;
    seen.add(a);
  }
  const keys = Object.keys(a);
  return Array.isArray(a) === Array.isArray(b) && keys.length === Object.keys(b).length && keys.every((key) => key in b && same(a[key], b[key], seen));
};
// What json() gives: computed values worked out, dates as text, and parts that did not change are the same object
const views = new WeakMap<object, any>();
let live = 0;
const view = (copy: any, self?: any): any => {
  if (__COMPUTED__ && copy?.[CV]) return live++, view(snapshot(raw(copy.call(self))), self);
  if (copy instanceof Date) return copy.toJSON();
  if (!isPlain(copy)) return copy;
  let out = views.get(copy);
  if (out) return out;
  const before = live, of = nodeOf(origin.get(copy) || copy).p;
  views.set(copy, (out = Array.isArray(copy) ? [] : {}));
  origin.set(out, 0);
  for (const key of Object.keys(copy)) out[key] = view(copy[key], of);
  if (live > before) views.delete(copy);
  return out;
};
export const json = <T extends object>(state: T): T => (__JSON__ ? view(snapshot(raw(state))) : snapshot(raw(state)));
export const plain = <T extends object>(state: T): T => snapshot(raw(state));

export const restore = (copy: any): any => {
  const value = origin.get(copy);
  if (!value) return copy;
  fill(value, copy, restore);
  nodeOf(value).s = copy;
  if (__FAST__) nodeOf(value).d = 0;
  return value;
};
export const merge = (to: any, from: any): any => {
  if (!isPlain(to) || !isPlain(from) || Array.isArray(to) !== Array.isArray(from)) return from;
  const rows = Array.isArray(to) && new Map(to.map((row, i) => [row?.id ?? i, row]));
  fill(to, from, (value: any, key: string) => merge(rows ? rows.get(value?.id ?? +key) : to[key], value));
  return to;
};
const fill = (to: any, from: any, each: (value: any, key: string) => any) => {
  let different = false;
  const next: any = {};
  for (const key of Object.keys(from)) next[key] = clean(each(from[key], key));
  for (const key of Object.keys(to)) if (!(key in next)) different = delete to[key];
  let late = false;
  for (const key of Object.keys(next)) {
    if (!(key in to)) late = !Array.isArray(to);
    else if (late) delete to[key];
    else if (Object.is(next[key], to[key])) continue;
    different = true;
    to[key] = next[key];
  }
  if (Array.isArray(to)) to.length = from.length;
  if (different) changed(nodeOf(to));
};
