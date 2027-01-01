import {
  useMemo,
  useInsertionEffect,
  useSyncExternalStore,
} from "react";
import { Store, StoreState } from "../../core/store";
import { isComputed } from "../../core/computed-value";
import { changed, G, stateOf, storeOf, watch } from "../../core/store/engine";
import { follower, kind, track, again } from "../track";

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

/**
 * React hook for a Jods store. Uses `useSyncExternalStore` for tear-free
 * concurrent rendering and SSR (`getServerSnapshot`). Requires React 18+.
 *
 * Without a selector, the component draws again only when something was written
 * that its last drawing read. Reading `st.user.name` reads `user` of the store and
 * `name` of that object, so a new `user` draws again even if the name is the same,
 * and a write to `user.age` does not. Optional `selector` / `isEqual` (default
 * `Object.is`) skip re-renders when the selected slice is unchanged. Plain
 * object/array slices are snapshotted so in-place mutations (`items.push`,
 * `user.name = ...`) still re-render.
 */
export function useJods<T extends StoreState>(store: StoreOf<T>): StoreOf<T>;
export function useJods<T extends StoreState, S>(
  store: StoreOf<T>,
  selector: (state: T) => S,
  isEqual?: (a: S, b: S) => boolean
): S;
export function useJods<T extends StoreState, S>(
  store: StoreOf<T>,
  selector?: (state: T) => S,
  isEqual: (a: S, b: S) => boolean = Object.is
): StoreOf<T> | S {
  // Not in a ref: a drawing with another store may never get into the page, and then this one goes on
  const b = useMemo(() => {
    const me = follower(store), b: any = { me, n: 0, done: [], hear: (draw: () => void) => me.start(() => {
      b.n++;
      draw();
      if (b.select) return [storeOf(store), 0, 0, ...b.reads]; // React has asked the selector again. It can read something else now, and still give the same
    }) };
    return b;
  }, [store]);
  const now = again(selector ? {} : b.me);
  b.select = selector;

  const getSnapshot = (): S | T | number => {
    // React asks once more before it shows a drawing. Was something written that it read, and that nobody heard of yet?
    if (!selector) return changed(now) ? -1 - b.n : b.n;
    // Nothing was written since, and it is the same question
    const key = [G.gen, selector, isEqual];
    if (key.every((k, i) => k === b.done[i])) return b.shown;
    const reads: any = { l: [] }, live = watch(reads, () => selector(proxied(stateOf(storeOf(store)!), store)));
    b.reads = reads.l; // another store too, maybe inside of a computed value
    // A shallow `isEqual` would see new objects each time: what is held is a copy
    if (!b.done[0] || !(same(b.held, live) || (isEqual !== Object.is && isEqual(b.held, live)))) {
      b.held = clone(live);
      b.shown = kind(live) ? b.held : live;
    }
    b.done = key;
    return b.shown;
  };

  const snap = useSyncExternalStore(b.hear, getSnapshot, getSnapshot);
  if (selector) now.l = [storeOf(store), 0, 0, ...b.reads]; // it hears of every write, and React compares what it selects
  useInsertionEffect(() => b.me.take(now));
  return selector ? (snap as S) : (track(store, now) as StoreOf<T>);
}
