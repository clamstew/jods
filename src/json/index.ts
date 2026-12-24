import { isComputed } from "../core/computed-value";
import { Store, StoreState } from "../core/store";
import {
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "../core/store/signal";
import { STORE_CTX, STORE_GEN, STORE_NESTED, STORE_QUIET } from "../core/store/store-meta";

type Ctx = { // Ctx: store subscription context
  [STORE_GEN]?: number;
  [STORE_NESTED]?: string | true;
  [STORE_QUIET]?: boolean;
  signals: Map<string, { 0: () => any }>;
  ck: Set<string>; // ck: definedComputedKeys
  proxy: any;
};

type Path = (string | number)[]; // Path: computed slot path
// Used: a slot to look at again: a computed value, or a store with its STORE_GEN then
type Used = [path: Path, ctx?: Ctx, gen?: number];
type Snap = { // Snap: cached json() snapshot
  snap: any;
  used: Used[];
  raws: Map<string, any>; // raws: raw top-level values it was made from
};

const storeSnapshots = new WeakMap<object, Snap>();

function readComputed(read: () => any): any {
  const prev = getCurrentSubscriber();
  if (prev) setCurrentSubscriber(null);
  try {
    return read();
  } finally {
    if (prev) setCurrentSubscriber(prev);
  }
}

// Values same() may still compare for this root key. Cyclic or heavily shared
// data would otherwise be walked again on every path that leads to it.
let left = 0;

/**
 * True when `prev` is still an exact snapshot of `obj`. Nothing is allocated.
 * Computed values, other stores, very deep (maybe cyclic) data and an empty
 * budget answer false: the caller then clones, which handles all of them.
 */
function same(obj: any, prev: any, depth: number): boolean {
  if (obj === null || typeof obj !== "object") return Object.is(obj, prev) && !isComputed(obj);
  // A date has no keys, so it would look like `{}`. Its snapshot is a string.
  if (!prev || typeof prev !== "object" || obj instanceof Date || obj[STORE_CTX] || --left < 0) return false;
  if (depth > 199) return !!(left = 0);
  if (Array.isArray(obj)) {
    let i = obj.length;
    if (!Array.isArray(prev) || prev.length !== i) return false;
    while (i--) if (!same(obj[i], prev[i], depth + 1)) return false;
    return true;
  }
  if (Array.isArray(prev)) return false;
  const keys = Object.keys(prev);
  let n = 0; // n: keys matched so far; order counts, JSON text shows it
  for (const key in obj)
    if (keys[n++] !== key || !same(obj[key], prev[key], depth + 1)) return false;
  return n === keys.length;
}

/**
 * Clone `obj`, reusing the direct children of `prev` (its last snapshot) that
 * still hold the same values. Values are compared, not tracked, so a reused
 * part cannot be stale.
 */
function deepClone(
  obj: any,
  vis = new Map<object, any>(), // vis: visited clone map
  used?: Used[],
  path?: Path,
  prev?: any // prev: last snapshot of the same slot
): any {
  if (obj === null || typeof obj !== "object") return obj;
  // As in JSON.stringify(). A date has no keys, so a copy would be `{}`.
  if (obj instanceof Date) return obj.toJSON();
  if (vis.has(obj)) return vis.get(obj);
  const ctx = used && obj[STORE_CTX];
  if (ctx) used.push([path!, ctx, ctx[STORE_GEN]]);
  const arr = Array.isArray(obj);
  const out: any = arr ? [] : {}; // out: cloned object
  vis.set(obj, out);
  const put = (key: any, value: any): void => {
    if (value !== null && typeof value === "object") {
      const old = prev?.[key]; // old: last snapshot of this slot
      value =
        old && same(value, old, 0)
          ? old
          : deepClone(value, vis, used, used && path!.concat(key), old);
    } else if (!arr && isComputed(value)) {
      if (used) used.push([path!.concat(key)]);
      value = readComputed(() => value());
    }
    out[key] = value;
  };
  if (arr) for (let i = 0; i < obj.length; i++) put(i, obj[i]);
  else for (const key in obj) put(key, obj[key]);
  return out;
}

const at = (root: any, path: Path): any => // at: value at computed path
  path.reduce((value, key) => value[key], root);

function cloneAlong(root: any, path: Path, value: any, i = 0): any {
  const next = Array.isArray(root) ? root.slice() : { ...root };
  const k = path[i++];
  next[k] = i < path.length ? cloneAlong(root[k], path, value, i) : value;
  return next;
}

const isFresh = ([, ctx, gen]: Used): boolean =>
  !ctx || (!ctx[STORE_QUIET] && ctx[STORE_GEN] === gen);

function buildStoreSnapshot(ctx: Ctx, last: Snap | undefined): Snap {
  const { signals, ck, proxy } = ctx;
  const nested = ctx[STORE_NESTED];
  ctx[STORE_NESTED] = undefined;
  const used: Used[] = [[[], ctx, ctx[STORE_GEN]]];
  const raws = new Map<string, any>();
  const next: any = {};
  let inner: Used[]; // inner: what is under this root key
  for (const [key, signal] of signals) {
    if (ck.has(key) || (signal[0] as any).__del) continue; // __del: deleted tombstone
    const raw = signal[0]();
    if (raw !== null && typeof raw === "object") {
      if (
        last &&
        nested !== true &&
        nested !== key &&
        last.raws.get(key) === raw &&
        // A reader must read a store inside, to hear about its changes.
        (inner = last.used.filter((u) => u[0][0] === key)).every(
          (u) => u[1] && !getCurrentSubscriber() && isFresh(u)
        )
      ) {
        used.push(...inner);
        next[key] = last.snap[key];
      } else {
        const old = last?.snap[key]; // old: last snapshot of this root key
        left = 1e6;
        next[key] =
          old && same(raw, old, 0)
            ? old
            : deepClone(raw, undefined, used, [key], old);
      }
    } else next[key] = raw;
    raws.set(key, raw);
  }
  for (const key of ck) {
    used.push([[key]]);
    next[key] = readComputed(() => proxy[key]);
  }
  return { snap: next, used, raws };
}

/**
 * Transforms a store into a plain JSON object with computed values resolved.
 *
 * jods stores (branded with STORE_CTX) cache against STORE_GEN and reuse
 * unchanged nested snapshots after shallow writes. Nested writes mark all
 * nested keys. json() rebuilds each top-level key that had a nested change
 * and reuses unchanged snapshots. Stores with computed() keep the cached
 * root on a STORE_GEN hit and re-read only tracked computed paths.
 * Treat snapshots as read-only.
 */
export function json<T extends StoreState>(
  storeOrState: T | (T & Store<T>)
): T {
  const ctx =
    storeOrState && typeof storeOrState === "object"
      ? ((storeOrState as any)[STORE_CTX] as Ctx | undefined)
      : undefined;

  if (ctx && ctx.signals) {
    const c: any = getCurrentSubscriber(); // c: currentSubscriber
    if (c) {
      c.__g = 1; // __g: global dependency flag
      if (!c._j) Reflect.ownKeys(ctx.proxy); // tracks the key list; _j: jods store tracker
      if ((ctx as any).cbMap.get(c) === c) {
        c.rec = 1; // rec: recorded own-store dependency
        (ctx as any).globals.add(c);
      }
    }
    // `ctx.proxy`, not the argument: read through another store, the same store
    // is another object, and both would clear the one STORE_NESTED mark.
    const { proxy } = ctx;
    const cached = storeSnapshots.get(proxy);
    const fresh = cached?.used.every(isFresh);
    // A reader reads everything again, also the stores inside, to hear about
    // their changes. It still gets the same object while nothing changed.
    if (c || !fresh) {
      const made = buildStoreSnapshot(ctx, cached);
      if (!fresh) {
        storeSnapshots.set(proxy, made);
        return made.snap;
      }
    }
    for (const [path, inner] of cached!.used) {
      if (inner) continue; // a store: isFresh() looked at it
      const value = readComputed(() => at(proxy, path));
      if (!Object.is(value, at(cached!.snap, path)))
        cached!.snap = cloneAlong(cached!.snap, path, value);
    }
    return cached!.snap;
  }

  const source =
    storeOrState &&
    typeof storeOrState === "object" &&
    typeof (storeOrState as Store<T>).getState === "function"
      ? (storeOrState as Store<T>).getState()
      : storeOrState;
  return deepClone(source) as T;
}
