// The same API as jods. One node for each object: who read it, and when it changed.
// Whoever reads anything of an object runs again when anything of it changes. Keys are not followed.
export interface Reader {
  run(): void;
  on: Set<Node>; // the objects that it read
}
export interface Node {
  o: any; // the object itself
  p: any; // its proxy
  r?: Set<Reader>;
  v: number; // the number of its last change
  s?: any; // its last snapshot
}

const nodes = new WeakMap<object, Node>();
let reader: Reader | null = null;
let version = 0;

export const isPlain = (value: any) => {
  if (!value || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return !proto || proto === Object.prototype || Array.isArray(value);
};
/** The object behind a proxy, or the value itself. */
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

export const track = (node: Node) => {
  if (reader && !reader.on.has(node)) {
    reader.on.add(node);
    (node.r ||= new Set()).add(reader);
  }
};
export const changed = (node: Node) => {
  node.v = ++version;
  if (node.r) for (const one of [...node.r]) one.run();
};

/** Takes proxies out of new data, for example out of the result of `list.filter()`. */
const clean = (value: any) => {
  value = raw(value);
  if (isPlain(value) && !nodes.has(value) && !Object.isFrozen(value)) {
    nodeOf(value);
    for (const key of Object.keys(value)) {
      const own = Object.getOwnPropertyDescriptor(value, key)!;
      if (own.writable && Object(own.value) === own.value) value[key] = clean(own.value);
    }
  }
  return value;
};

// Methods of arrays that look for a value, and those that change the array: they tell the readers once.
const finds = /^(indexOf|lastIndexOf|includes)$/;
const changes = /^(push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin)$/;

const handler: ProxyHandler<any> = {
  get(o, key, self) {
    const node = nodes.get(o)!;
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
    track(node);
    return wrap(value);
  },
  set(o, key, value, self) {
    const own = Object.getOwnPropertyDescriptor(o, key);
    value = clean(value);
    if (own?.set) return Reflect.set(o, key, value, self);
    if (own && Object.is(own.value, value)) return true;
    if (!Reflect.set(o, key, value)) return false;
    changed(nodes.get(o)!);
    return true;
  },
  deleteProperty(o, key) {
    if (key in o) {
      delete o[key];
      changed(nodes.get(o)!);
    }
    return true;
  },
  has: (o, key) => (track(nodes.get(o)!), key in o),
  ownKeys: (o) => (track(nodes.get(o)!), Reflect.ownKeys(o)),
};

/** Runs `fn`. When an object that it read changes, `one.run()` is called. */
export function watch<T>(one: Reader | null, fn: () => T): T {
  const before = reader;
  if (one) stop(one);
  reader = one;
  try {
    return fn();
  } finally {
    reader = before;
  }
}
export const stop = (one: Reader) => {
  for (const node of one.on) node.r!.delete(one);
  one.on.clear();
};

export const store = <T extends object>(state: T): T => nodeOf(clean(state)).p;

export function computed<T>(fn: () => T): () => T {
  const own: Reader = { run() {}, on: new Set() };
  let at = -1;
  let value: T;
  return () => {
    // It listens to nothing, so nobody has to stop it. It looks at the numbers of what it read.
    let old = at < 0;
    for (const node of own.on) old ||= node.v > at;
    if (old) {
      const before = reader;
      reader = { run() {}, on: new Set() };
      try {
        value = fn();
        at = version;
        own.on = reader.on;
        for (const node of own.on) node.r!.delete(reader);
      } finally {
        reader = before;
      }
    }
    own.on.forEach(track);
    return value;
  };
}

/** Runs `fn` after changes, once for all changes of one click. Returns a function that stops it. */
export function onUpdate<T extends object>(state: T, fn: (now: T) => void, first = false) {
  let waits = false;
  let off = false;
  const go = () => {
    if (off) return;
    waits = false;
    fn(watch(one, () => snapshot(raw(state))));
  };
  const one: Reader = { on: new Set(), run: () => waits || ((waits = true), queueMicrotask(go)) };
  if (first) go();
  else watch(one, () => snapshot(raw(state)));
  return () => ((off = true), stop(one));
}

const origin = new WeakMap<object, any>(); // snapshot -> the object that it was made of
/** A frozen copy of an object. Parts that did not change are the same object as in the last copy. */
export const snapshot = (value: any): any => {
  if (!isPlain(value) || Object.isFrozen(value)) return value;
  const node = nodeOf(value);
  track(node);
  const list = Array.isArray(value);
  const copy: any = list ? [] : {};
  const keys = Object.keys(value);
  const { s } = node;
  let same = s && Object.keys(s).length === keys.length;
  for (const key of keys) {
    copy[key] = snapshot(raw(value[key]));
    same &&= Object.is(copy[key], s[key]);
  }
  if (same) return s;
  origin.set(copy, value);
  return (node.s = Object.freeze(copy));
};
/** The same content, also in other objects. */
export const same = (a: any, b: any): boolean => {
  if (Object.is(a, b) || !isPlain(a) || !isPlain(b)) return Object.is(a, b);
  const keys = Object.keys(a);
  return Array.isArray(a) === Array.isArray(b) && keys.length === Object.keys(b).length && keys.every((key) => key in b && same(a[key], b[key]));
};
export const json = <T extends object>(state: T): T => snapshot(raw(state));

/** Gives the objects of a snapshot back what they had. They stay the same objects. */
export const restore = (copy: any): any => {
  const value = origin.get(copy);
  if (!value) return copy;
  fill(value, copy, restore);
  nodeOf(value).s = copy; // the same again, so nothing is different from this step
  return value;
};
/** Puts data from outside into an object. Rows with the same `id` stay the same objects. */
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
  let late = false; // a key comes back: those behind it have to stay behind it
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
