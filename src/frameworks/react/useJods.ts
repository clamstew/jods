import { useCallback, useRef, useSyncExternalStore } from "react";
import { Store, StoreState } from "../../core/store";
import { isComputed } from "../../core/computed-value";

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

function same(a: any, b: any) {
  if (Object.is(a, b)) return true;
  if (!kind(a) && !kind(b)) return false;
  try {
    return JSON.stringify(a) == JSON.stringify(b);
  } catch {
    return false;
  }
}

type StoreOf<T extends StoreState> = T & Store<T>;

/**
 * React hook for a Jods store. Uses `useSyncExternalStore` for tear-free
 * concurrent rendering and SSR (`getServerSnapshot`). Requires React 18+.
 *
 * Optional `selector` / `isEqual` (default `Object.is`) skip re-renders when
 * the selected slice is unchanged. Plain object/array slices are snapshotted so
 * in-place mutations (`items.push`, `user.name = ...`) still re-render.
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
    };
  }
  const b = box.current;
  b.select = selector;
  b.eq = isEqual;

  const getSnapshot = (): S | T => {
    if (b.ready && b.seenGen === b.gen && b.seenSelect === b.select && b.seenEq === b.eq) return b.shown;
    const state = proxied(store.getState(), store);
    if (!b.select) {
      b.shown = state;
      b.ready = 1;
      b.seenGen = b.gen;
      b.seenSelect = b.select;
      b.seenEq = b.eq;
      return state;
    }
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

  const subscribe = useCallback(
    (onChange: () => void) => {
      const off = store.subscribe(
        () => {
          b.gen++;
          onChange();
        },
        { skipInitialCall: true }
      );
      const prev = b.shown;
      if (!b.select) {
        if (!same(prev, store.getState())) {
          b.gen++;
          onChange();
        }
      } else {
        b.gen++;
        if (!Object.is(prev, getSnapshot())) onChange();
      }
      return off;
    },
    [store]
  );

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
