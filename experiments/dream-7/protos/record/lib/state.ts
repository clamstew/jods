/** Every object in a state carries who it is, under this key. Copies such as `{ ...item }` do not get it. */
export const NODE = Symbol("node");

/** Who an object is. When a copy takes its place, the node stays, with the new data and the new proxy. */
export class Node {
  proxy: any;
  // Only with a log, see log.ts:
  declare id?: string;
  declare uses: number;
  declare lists: number;
  declare only?: string;
  declare onlyTime?: string;
  declare times?: Record<string, string>;
  declare entries?: Map<string, any>;
  declare order?: any[];
  constructor(public data: any, public home: Home) {
    this.proxy = new Proxy(data, home);
  }
}

/** What all objects of one state have in common. It is also the handler of their proxies. */
export class Home {
  /** Objects that were written to since the last turn, with the old values. Only filled for a log. */
  dirty = new Map<any, Record<string, any>>();
  /** What became part of the state in this turn. */
  fresh: any[] = [];
  log?: { flush(): void };
  event?: Event;

  set(data: any, key: any, value: any) {
    const old = data[key];
    value = wrap(value, this);
    if (Object.is(old, value) && (value !== undefined || key in data)) return true;
    this.write(data, key, old, value);
    data[key] = value;
    return true;
  }

  deleteProperty(data: any, key: any) {
    if (key in data) this.write(data, key, data[key]);
    return delete data[key];
  }

  write(data: any, key: any, old: any, value?: any) {
    if (process.env.NODE_ENV !== "production") trace.write?.(data, key, old, value);
    if (this.log) {
      if (!this.dirty.size) this.event = globalThis.event;
      let before = this.dirty.get(data);
      if (!before) this.dirty.set(data, (before = { __proto__: null } as any));
      if (!Array.isArray(data) && !(key in before!)) before![key] = old;
    }
    wake(this);
  }
}

/** Development only: dev.ts listens here. */
export const trace: { write?(data: any, key: any, old: any, value: any, by?: string): void; draw?(): void } = {};

/** A plain object or list becomes part of a state, with all that is in it. Anything else stays as it is. */
export function wrap(value: any, home: Home): any {
  if (!value || typeof value != "object") return value;
  if (value[NODE]) return value[NODE].proxy;
  const list = Array.isArray(value);
  if (!list && ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return value;
  if (!Object.isExtensible(value)) value = list ? [...value] : { ...value };
  const node = new Node(value, home);
  Object.defineProperty(value, NODE, { value: node, writable: true });
  home.fresh.push(value);
  inside(value, home);
  return node.proxy;
}

function inside(data: any, home: Home) {
  for (const key in data) {
    const child = data[key];
    if (child && typeof child == "object" && !isGetter(data, key)) data[key] = wrap(child, home);
  }
}

/**
 * `(groups[key] ??= []).push({ … })` writes into the new list itself, and not through its proxy: that is what
 * JavaScript gives back. So look again, at the end of the turn, into all that is new.
 */
export function settle(home: Home) {
  for (const data of home.fresh) inside(data, home);
  home.fresh = [];
}

export const isGetter = (data: any, key: string) => !!Object.getOwnPropertyDescriptor(data, key)?.get;

/** Plain data that the page follows: `counter.count++`. */
export function state<T extends object>(start: T): T {
  const home = new Home();
  const proxy = wrap(start, home);
  if (process.env.NODE_ENV !== "production") (home as any).root = proxy[NODE].data;
  return proxy;
}

const due = new Set<Home>();
export const views = new Set<() => void>();

/** Once all code of this turn has run: one record for all it wrote, then one drawing. */
export function wake(home: Home) {
  if (!due.size) queueMicrotask(turn);
  due.add(home);
}

function turn() {
  for (const home of due) {
    settle(home);
    home.log?.flush();
  }
  due.clear();
  if (process.env.NODE_ENV !== "production") trace.draw?.();
  views.forEach((view) => view());
}
