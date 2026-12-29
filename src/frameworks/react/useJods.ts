import {
  useCallback,
  useInsertionEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { Store, StoreState } from "../../core/store";
import { isComputed } from "../../core/computed-value";
import { storeOf } from "../../core/store/engine";

function proxied<T extends object>(target: T, store: T & Store<T>): T {
  return new Proxy(target, {
    get(obj, prop) {
      const value = Reflect.get(obj, prop);
      return isComputed(value)
        ? (value as unknown as (this: typeof store) => unknown).call(store)
        : value;
    },
  });
}

const kind = (v: any) =>
  !v || typeof v != "object" ? 0 : Array.isArray(v) || (v = Object.getPrototypeOf(v)) == Object.prototype || !v;

function clone(v: any, s: Map<any, any> = new Map()): any {
  if (!kind(v)) return v;
  if (s.has(v)) return s.get(v);
  const o: any = Array.isArray(v) ? [] : {};
  s.set(v, o);
  if (Array.isArray(v)) v.forEach((x, i) => (o[i] = clone(x, s)));
  else Object.keys(v).forEach((k) => (o[k] = clone(v[k], s)));
  return o;
}

function same(a: any, b: any, seen?: Map<any, Map<any, boolean>>): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a != "object" || typeof b != "object") return false;
  if (a instanceof Date || b instanceof Date)
    return (
      a instanceof Date &&
      b instanceof Date &&
      Object.is(a.getTime(), b.getTime())
    );
  if (a instanceof RegExp || b instanceof RegExp)
    return (
      a instanceof RegExp &&
      b instanceof RegExp &&
      a.source === b.source &&
      a.flags === b.flags
    );

  const set = a instanceof Set && b instanceof Set;
  const map = a instanceof Map && b instanceof Map;
  const arr = Array.isArray(a);
  if (!set && !map && (!kind(a) || !kind(b) || arr !== Array.isArray(b)))
    return false;

  seen ||= new Map();
  let pairs = seen.get(a);
  if (!pairs) seen.set(a, (pairs = new Map()));
  if (pairs.has(b)) return pairs.get(b)!;
  pairs.set(b, true);

  let result: boolean;
  if (set || map) {
    result = a.size === b.size;
    if (result) {
      const entries = (v: any): [any, any][] =>
        set ? [...v].map((x) => [x, x]) : [...v];
      const rest = entries(b);
      for (const [k, v] of entries(a)) {
        const i = rest.findIndex(
          ([l, w]) => same(k, l, seen) && same(v, w, seen)
        );
        if (i < 0) {
          result = false;
          break;
        }
        rest.splice(i, 1);
      }
    }
  } else {
    const keys = Object.keys(a);
    result =
      (!arr || a.length === b.length) &&
      keys.length === Object.keys(b).length &&
      keys.every(
        (k) =>
          Object.prototype.hasOwnProperty.call(b, k) &&
          same(a[k], b[k], seen)
      );
  }
  pairs.set(b, result);
  return result;
}

type StoreOf<T extends StoreState> = T & Store<T>;
type TrackBox = {
  p: PropertyKey[][];
  v: unknown[];
  n: number;
};

function readPath(store: any, path: PropertyKey[]): unknown {
  let x: any = store;
  for (let j = 0; j < path.length; j++) x = x?.[path[j]];
  return isComputed(x) ? x.call(store) : x;
}

function trackedChanged(store: any, b: TrackBox): boolean {
  const { p, v } = b;
  if (!p.length) return true;
  let changed = false;
  for (let i = 0; i < p.length; i++) {
    // Read every path so subscribe() keeps the same keys after the first change.
    // Core records each read as [object, key, value] and wakes when Object.is fails.
    if (!Object.is(readPath(store, p[i]), v[i])) changed = true;
  }
  return changed;
}

function track(o: any, root: any, b: TrackBox, path: PropertyKey[]): any {
  return new Proxy(o, {
    get(_, k) {
      if (typeof k === "symbol") return Reflect.get(o, k);
      const next = path.concat(k as PropertyKey);
      let v = o[k as any];
      if (isComputed(v)) v = v.call(root);
      b.p.push(next);
      b.v.push(v);
      return kind(v) ? track(v, root, b, next) : v;
    },
  });
}

/**
 * React hook for a Jods store. Uses `useSyncExternalStore` for tear-free
 * concurrent rendering and SSR (`getServerSnapshot`). Requires React 18+.
 *
 * Without a selector, reads are tracked the same way core tracks them: each
 * read records the object, the key, and the value, and the component re-renders
 * only when `Object.is` says a recorded value changed. Reading `st.user.name`
 * records `user` on the store and `name` on that object, so replacing `user`
 * re-renders even when `name` is unchanged, and an in-place write to a sibling
 * key such as `user.age` does not. Optional `selector` / `isEqual` (default
 * `Object.is`) skip re-renders when the selected slice is unchanged. Plain
 * object/array slices are snapshotted so in-place mutations (`items.push`,
 * `user.name = ...`) still re-render.
 */
export function useJods<T extends StoreState>(store: StoreOf<T>): T;
export function useJods<T extends StoreState, S>(
  store: StoreOf<T>,
  selector: (state: T) => S,
  isEqual?: (a: S, b: S) => boolean
): S;
export function useJods<T extends StoreState, S>(
  store: StoreOf<T>,
  selector?: (state: T) => S,
  isEqual: (a: S, b: S) => boolean = Object.is
): T | S {
  const box = useRef<any>(null);
  if (!box.current || box.current.store !== store) {
    box.current = {
      store,
      select: selector,
      eq: isEqual,
      held: undefined,
      shown: undefined,
      ready: 0,
      gen: 0,
      seenGen: -1,
      seenSelect: selector,
      seenEq: isEqual,
      p: [],
      v: [],
      n: 0,
    };
  }
  const b = box.current;
  b.select = selector;
  b.eq = isEqual;

  const getSnapshot = (): S | T | number => {
    if (!b.select) return b.n;
    if (b.ready && b.seenGen === b.gen && b.seenSelect === b.select && b.seenEq === b.eq) return b.shown;
    const state = proxied(store.getState(), store);
    const live = b.select(state);
    const custom = b.eq !== Object.is;
    if (b.ready && (custom ? b.eq(b.held, live) : same(b.held, live))) {
      b.seenGen = b.gen;
      b.seenSelect = b.select;
      b.seenEq = b.eq;
      return b.shown;
    }
    b.held = clone(live);
    b.shown = kind(live) ? b.held : live;
    b.ready = 1;
    b.seenGen = b.gen;
    b.seenSelect = b.select;
    b.seenEq = b.eq;
    return b.shown;
  };

  const local: TrackBox = { p: [], v: [], n: 0 };

  const subscribe = useCallback(
    (onChange: () => void) => {
      const listen = () => {
        if (b.select) {
          b.gen++;
          onChange();
          return;
        }
        if (trackedChanged(store, b)) {
          b.n++;
          onChange();
        }
      };
      const arm = () => {
        if (typeof b.off === "function") b.off();
        b.off = store.subscribe(listen, { skipInitialCall: true });
      };
      b.arm = arm;
      arm();
      if (b.select) {
        const prev = b.shown;
        b.gen++;
        if (!Object.is(prev, getSnapshot())) onChange();
      } else if (!b.p.length) {
        const writes = storeOf(store)?.n;
        if (b.writes !== writes) {
          b.writes = writes;
          b.n++;
          onChange();
        }
      } else if (trackedChanged(store, b)) {
        b.n++;
        onChange();
      }
      return () => {
        b.arm = 0;
        if (typeof b.off === "function") b.off();
        b.off = 0;
      };
    },
    [store]
  );

  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useInsertionEffect(() => {
    if (b.select) return;
    b.p = local.p;
    b.v = local.v;
    b.writes = storeOf(store)?.n;
    b.arm?.();
  });
  if (b.select) return snap as S;
  return track(store, store, local, []) as T;
}
