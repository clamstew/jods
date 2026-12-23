// jods 5 sketch: write through the store, read plain snapshots.
//
// The state is one tree of plain objects that is never changed once someone has
// read it. A write copies the objects on the way to the changed one and shares
// the rest, so `before.rows === after.rows` means "no row changed". Undo,
// saving and sync are short because of that.

type Listener = (next: any, prev: any, origin?: unknown) => void;

interface Root {
  epoch: number; // goes up when a snapshot is handed out; older objects are then read-only
  depth: number; // open change() calls
  told: any; // the snapshot listeners last saw
  subs: Set<Listener>;
}

/** One place in the tree. Its value changes; the place stays. */
interface Node {
  root: Root;
  value: any;
  epoch: number; // the value may be changed in place while this equals root.epoch
  up?: Node;
  key: string;
  dead?: boolean; // removed from the store
  kids?: Map<object, Node>;
  proxy: any;
}

const NODE = Symbol();
const DEV = process.env.NODE_ENV !== "production";

export const isObject = (v: any): v is Record<string, any> =>
  !!v && typeof v === "object";
const isTree = (v: any) =>
  Array.isArray(v) ||
  (isObject(v) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(v)));
const clone = (v: any) => (Array.isArray(v) ? v.slice() : { ...v });

function makeNode(root: Root, value: any, up?: Node, key = ""): Node {
  const node = { root, value, epoch: -1, up, key } as Node;
  // The target only tells the engine "array or object"; `get` reads the node.
  const target: any = Array.isArray(value) ? [] : {};
  target[NODE] = node;
  node.proxy = new Proxy(target, handler);
  return node;
}

/** The node behind a proxy, with its value up to date. */
const nodeOf = (v: any): Node | undefined => (isObject(v) ? v[NODE as any] : undefined);

/** The current state as plain data. It never changes later. */
export function snap<T>(value: T): T {
  const node = nodeOf(value);
  if (!node) return value;
  node.root.epoch++;
  return DEV ? freeze(node.value) : node.value;
}

function freeze(value: any): any {
  if (isObject(value) && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
}

/** Plain data for an assigned value, which may be or contain store objects. */
function plain(value: any): any {
  if (!isObject(value)) return value;
  if (nodeOf(value)) return snap(value);
  if (DEV && Object.isFrozen(value)) return value;
  if (!isTree(value)) {
    if (value instanceof Date) return value.toJSON();
    throw new TypeError(
      `jods: ${value.constructor?.name ?? "this object"} can't be stored. Use plain objects and arrays.`
    );
  }
  let out = value;
  for (const key of Object.keys(value)) {
    const next = plain(value[key]);
    if (next !== value[key]) {
      if (out === value) out = clone(value);
      out[key] = next;
    }
  }
  return out;
}

/** Make a node's value safe to change in place, copying up to the root once. */
function own(node: Node): any {
  const { root, up } = node;
  if (node.dead) throw new Error("jods: this object is no longer in the store.");
  const parent = up && own(up);
  if (node.epoch !== root.epoch) {
    const old = node.value;
    node.value = clone(old);
    node.epoch = root.epoch;
    if (up) {
      parent[place(node, old)] = node.value;
      up.kids!.delete(old);
      up.kids!.set(node.value, node);
    }
  }
  return node.value;
}

/** Where a node sits in its parent now: rows move when the list changes. */
function place(node: Node, value = node.value): string {
  const list = node.up!.value;
  if (list[node.key] !== value) node.key = String(list.indexOf(value));
  return node.key;
}

function kill(node: Node | undefined): void {
  if (!node) return;
  node.dead = true;
  node.kids?.forEach(kill);
}

function child(node: Node, key: string): any {
  let value = node.value[key];
  if (!isObject(value)) return value;
  const kids = (node.kids ??= new Map());
  let kid = kids.get(value);
  if (kid && kid.key !== key) {
    if (node.value[kid.key] === value) {
      // The same object in two places: from here on they are separate
      own(node)[key] = value = clone(value);
      kid = undefined;
    } else kid.key = key;
  }
  if (!kid) kids.set(value, (kid = makeNode(node.root, value, node, key)));
  return kid.proxy;
}

/** Forget one value's node, if that value has left this object. */
function drop(node: Node, value: any): void {
  const kid = isObject(value) && node.kids?.get(value);
  if (!kid) return;
  const now = node.value;
  if (Array.isArray(now) ? now.includes(value) : now[kid.key] === value) return;
  kill(kid);
  node.kids!.delete(value);
}

/** Forget every node whose value has left this object. */
function prune(node: Node): void {
  if (!node.kids) return;
  const left = new Set(Object.values(node.value));
  node.kids.forEach((kid, value) => {
    if (left.has(value)) return;
    kill(kid);
    node.kids!.delete(value);
  });
}

function write(node: Node, key: string, value: any, remove?: boolean): void {
  if (key === "__proto__") return;
  value = plain(value);
  const old = node.value[key];
  if (remove ? !(key in node.value) : old === value && key in node.value) return;
  const target = own(node);
  if (remove) delete target[key];
  else target[key] = value;
  if (key === "length") prune(node);
  else drop(node, old);
  tell(node.root);
}

const roots = new WeakMap<Root, Node>();

function tell(root: Root, origin?: unknown): void {
  if (root.depth) return;
  const prev = root.told;
  const node = roots.get(root)!;
  if (node.value === prev && node.epoch !== root.epoch) return;
  if (!root.subs.size) return;
  const next = (root.told = snap(node.proxy));
  for (const fn of [...root.subs]) fn(next, prev, origin);
}

// These run on the plain list in one step, not once per moved item
const MUTATORS = ["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"];
// These hand the callback plain rows, so searching 10,000 rows makes no proxies
const FINDERS = ["find", "findLast"];
const methods: Record<string, (node: Node, ...args: any[]) => any> = {};
for (const name of MUTATORS)
  methods[name] = (node, ...args) => {
    args = args.map((a) => (typeof a === "function" ? a : plain(a)));
    const list = own(node);
    const out = list[name](...args);
    if (name === "splice") out.forEach((row: any) => drop(node, row));
    else if (name === "pop" || name === "shift") drop(node, out);
    else if (name === "fill" || name === "copyWithin") prune(node);
    tell(node.root);
    return out === list ? node.proxy : out;
  };
for (const name of FINDERS)
  methods[name] = (node, fn) => {
    const i = snap(node.proxy)[name + "Index"](fn);
    return i < 0 ? undefined : child(node, String(i));
  };
for (const name of ["includes", "indexOf", "lastIndexOf"])
  methods[name] = (node, item, ...rest) => node.value[name](nodeOf(item)?.value ?? item, ...rest);

const handler: ProxyHandler<any> = {
  get(target, key) {
    const node: Node = target[NODE];
    if (key === NODE) return node;
    if (typeof key === "symbol") return node.value[key];
    if (Array.isArray(node.value)) {
      const method = Object.hasOwn(methods, key) && methods[key];
      if (method) return (...args: any[]) => method(node, ...args);
    }
    return Object.hasOwn(node.value, key) ? child(node, key) : node.value[key];
  },
  set(target, key, value) {
    write(target[NODE], key as string, value);
    return true;
  },
  deleteProperty(target, key) {
    write(target[NODE], key as string, undefined, true);
    return true;
  },
  has: (target, key) => key in target[NODE].value,
  ownKeys: (target) => Reflect.ownKeys(target[NODE].value),
  getOwnPropertyDescriptor(target, key) {
    const { value } = target[NODE] as Node;
    if (key === "length" && Array.isArray(value)) {
      target.length = value.length;
      return Reflect.getOwnPropertyDescriptor(target, key);
    }
    return Object.hasOwn(value, key)
      ? { value: value[key], writable: true, enumerable: true, configurable: true }
      : undefined;
  },
};

export function store<T extends object>(initial: T): T {
  if (!isTree(initial) || Array.isArray(initial))
    throw new TypeError("jods: store() takes an object. For a list, use store({ items: [...] }).");
  const root: Root = { epoch: 0, depth: 0, told: undefined, subs: new Set() };
  const node = makeNode(root, plain(initial));
  roots.set(root, node);
  root.told = node.value;
  return node.proxy;
}

/** Call `fn(next, prev, origin)` after every change. */
export function onChange<T extends object>(
  state: T,
  fn: (next: T, prev: T, origin?: unknown) => void
): () => void {
  const { root } = nodeOf(state)!;
  if (!root.subs.size) root.told = snap(roots.get(root)!.proxy);
  root.subs.add(fn as Listener);
  return () => void root.subs.delete(fn as Listener);
}

/** All writes in `fn` count as one change. If it throws, none of them happen. */
export function change<T extends object, R>(state: T, fn: () => R, origin?: unknown): R {
  const { root } = nodeOf(state)!;
  const node = roots.get(root)!;
  const before = snap(node.proxy);
  root.depth++;
  let ok = false;
  try {
    const out = fn();
    ok = true;
    return out;
  } finally {
    if (!ok) settle(node, before);
    root.depth--;
    tell(root, origin);
  }
}

/** Swap in a whole state, such as an undo step or a loaded one. */
export function replace<T extends object>(state: T, next: T, origin?: unknown): void {
  const node = nodeOf(state)!;
  settle(node, plain(next));
  tell(node.root, origin);
}

/** Point a node, and the ones below it that are still there, at new data. */
function settle(node: Node, value: any): void {
  if (node.value === value) return;
  const { kids } = node;
  node.value = value;
  node.epoch = -1;
  if (!kids) return;
  node.kids = new Map();
  const at = new Map<any, number>();
  if (Array.isArray(value))
    value.forEach((row, i) => at.set(row, i) && row?.id !== undefined && at.set(row.id, i));
  kids.forEach((kid, old) => {
    const key: any = Array.isArray(value) ? (at.get(old) ?? at.get((old as any).id) ?? -1) : kid.key;
    const next = value[key];
    if (!isObject(next) || Array.isArray(next) !== Array.isArray(old) || node.kids!.has(next))
      return kill(kid);
    kid.key = String(key);
    settle(kid, next);
    node.kids!.set(next, kid);
  });
}
