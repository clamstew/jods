// State: plain data that says when it changes. No tracking of who reads what:
// after a change, everything that shows or keeps data looks at it again.

const proxies = new WeakMap<object, any>();
const originals = new WeakMap<object, any>();
/** The plain object behind a state object. Other values come back as they are. */
export const raw = (value: any) => originals.get(value) ?? value;

export const isObject = (value: any): value is Record<string, any> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isData = (value: any) => {
  if (typeof value !== "object" || value === null) return false;
  if (Array.isArray(value)) return true;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

/** The last text, number or boolean that was read, and how many there were. `bind` finds the property behind `() => item.name` with it. */
export const read = { from: undefined as any, key: "" as PropertyKey, value: undefined as any, count: 0 };
/** `pure`: the page is being computed. `step`: the visit of a field that changes the state now, or null for changes that are no step for undo. */
export const now = { pure: false, step: undefined as object | null | undefined };

/** These work on the plain list. Through the proxy each item that moves would be a read and a write. */
const changesList = new Set<PropertyKey>(["push", "pop", "shift", "unshift", "splice", "reverse"]);

const handler: ProxyHandler<any> = {
  get(target, key, self) {
    const value = Reflect.get(target, key, self);
    if (typeof value === "function" && changesList.has(key) && Array.isArray(target))
      return (...args: any[]) => {
        writable(key);
        redraw();
        const result = value.apply(target, args.map(raw));
        return wrap(result);
      };
    if (typeof value === "object" && value) return wrap(plain(key, value));
    read.from = target;
    read.key = key;
    read.value = value;
    read.count++;
    return value;
  },
  set(target, key, value) {
    value = plain(key, raw(value));
    if (Object.is(target[key], value) && key in target) return true;
    writable(key);
    redraw();
    return Reflect.set(target, key, value);
  },
  deleteProperty(target, key) {
    writable(key);
    redraw();
    return Reflect.deleteProperty(target, key);
  },
};

/** Nobody would notice `map.set()` or `date.setHours()`, so they are an error. */
const plain = (key: PropertyKey, value: any) => {
  if (value instanceof Map || value instanceof Set || value instanceof Date)
    throw new TypeError(`${String(key)}: state holds plain data. Use an object, an array or a number instead of a ${value.constructor.name}.`);
  return value;
};

const writable = (key: PropertyKey) => {
  if (now.pure) throw new Error(`"${String(key)}" is changed while the page is drawn. Change it in a handler, as in onClick={() => …}.`);
};

const wrap = (value: any) => {
  if (originals.has(value) || !isData(value)) return value;
  let proxy = proxies.get(value);
  if (!proxy) {
    proxies.set(value, (proxy = new Proxy(value, handler)));
    originals.set(proxy, value);
  }
  return proxy;
};

/** Data that the page follows. Change it like any object: `counter.count++`. */
export function state<T extends object>(data: T): T {
  if (!isData(data)) throw new TypeError("state() needs an object: state({ count: 0 })");
  if (now.pure) throw new Error("state() is called while the page is drawn, so it would be new each time. Call it outside of the view.");
  return wrap(data);
}

/** Computes something. Changing state meanwhile is an error. */
export function pure<T>(compute: () => T): T {
  now.pure = true;
  try {
    return compute();
  } finally {
    now.pure = false;
  }
}

/** Run after a change, before the pages are drawn. */
export const watchers = new Set<() => void>();
export const pages = new Set<() => void>();
let waits = false;

/** Draws the page again soon. State does this itself. Use it for what is not state, such as the time. */
export function redraw() {
  if (waits) return;
  waits = true;
  queueMicrotask(flush);
}

/** Does now what waits for the next microtask. */
export function flush() {
  if (!waits) return;
  const run = (job: () => void) => {
    try {
      job();
    } catch (error) {
      reportError(error);
    }
  };
  watchers.forEach(run); // `waits` stays true: what they change is in this drawing
  waits = false;
  now.step = undefined;
  pages.forEach(run);
}

const placeOf = (list: any[], item: any) => {
  item = raw(item);
  return raw(list).findIndex((other: any) => raw(other) === item);
};

/** Takes an item out of a list. Gives its old place, or -1 if it was not there. */
export function remove<T>(list: T[], item: T): number {
  const at = placeOf(list, item);
  if (at >= 0) list.splice(at, 1);
  return at;
}

/** Moves an item in its list by some places. At the ends it stays. */
export function move<T>(list: T[], item: T, by: number) {
  const from = placeOf(list, item);
  const to = from + by;
  if (from >= 0 && to >= 0 && to < list.length) list.splice(to, 0, ...list.splice(from, 1));
}

const text = JSON.stringify;
const byId = (list: any[]) => new Map(list.map((item) => [raw(item)?.id, raw(item)]));
const haveIds = (list: any[]) => !byId(list).has(undefined) && byId(list).size === list.length;
const ids = (list: any[]) => text(list.map((item) => item.id));

/**
 * Makes the change between `from` and `to` in `mine`, and leaves everything else in it alone.
 * Objects stay the same objects, items of a list are found by their `id`.
 */
function merged(mine: any, from: any, to: any): any {
  mine = raw(mine);
  if (text(from) === text(to)) return mine;
  if (isObject(from) && isObject(to) && isObject(mine)) {
    for (const key in { ...from, ...to })
      if (key in to) mine[key] = merged(mine[key], from[key], to[key]);
      else delete mine[key];
    return mine;
  }
  const lists = [mine, from, to];
  if (!lists.every(Array.isArray) || !lists.every(haveIds)) return to;
  const [mines, froms, tos] = lists.map(byId);
  const known = (item: any) => froms.has(item.id) || tos.has(item.id);
  const result: any[] = [];
  if (ids(from) === ids(to)) {
    for (const [id, item] of mines) result.push(tos.has(id) ? merged(item, froms.get(id), tos.get(id)) : item);
  } else {
    for (const [id, item] of tos)
      if (mines.has(id)) result.push(merged(mines.get(id), froms.get(id) ?? {}, item));
      else if (!froms.has(id)) result.push(item);
    // What came from elsewhere stays behind its neighbour.
    let at = 0;
    for (const item of mines.values())
      if (!known(item)) result.splice(at++, 0, item);
      else if (result.includes(item)) at = result.indexOf(item) + 1;
  }
  mine.length = 0;
  for (const item of result) mine.push(item);
  return mine;
}

export function merge(target: object, from: object, to: object) {
  merged(target, from, to);
  redraw();
}
