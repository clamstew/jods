import { useCallback, useRef, useSyncExternalStore } from "react";
import { Store, StoreState } from "../../core/store";
import { isComputed } from "../../core/computed-value";

/** Proxy that auto-invokes computed properties when accessed. */
function proxied<T extends object>(target: T, store: T & Store<T>): T {
  return new Proxy(target, {
    get(obj, prop) {
      const value = Reflect.get(obj, prop);
      if (isComputed(value)) {
        return (value as unknown as (this: typeof store) => unknown).call(store);
      }
      return value;
    },
  });
}

const isObj = (v: unknown): v is object => v !== null && typeof v === "object";

/** Clone so later in-place mutations cannot rewrite the cached snapshot. */
function heldOf<S>(live: S): S {
  return isObj(live) ? (JSON.parse(JSON.stringify(live)) as S) : live;
}

function unchanged<S>(
  held: S,
  live: S,
  eq: (a: S, b: S) => boolean,
  custom: boolean
): boolean {
  if (custom) return eq(held, live);
  if (isObj(live) || isObj(held)) {
    return JSON.stringify(held) === JSON.stringify(live);
  }
  return Object.is(held, live);
}

type StoreOf<T extends StoreState> = T & Store<T>;

/**
 * React hook for a Jods store. Uses `useSyncExternalStore` for tear-free
 * concurrent rendering and SSR (`getServerSnapshot`). Requires React 18+.
 *
 * Optional `selector` / `isEqual` (default `Object.is`) skip re-renders when
 * the selected slice is unchanged. Object/array slices are snapshotted so
 * in-place mutations (`items.push`, `user.name = ...`) still re-render, and
 * cached references stay stable when the snapshot is unchanged.
 *
 * @example
 * ```jsx
 * const name = useJods(userStore, (s) => s.name);
 * ```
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
  type Box = {
    store: StoreOf<T>;
    select: typeof selector;
    eq: typeof isEqual;
    held: S | undefined;
    shown: S | T | undefined;
    ready: boolean;
    gen: number;
    seenGen: number;
    seenSelect: typeof selector;
    seenEq: typeof isEqual;
  };

  const box = useRef<Box>(null as unknown as Box);
  if (!box.current || box.current.store !== store) {
    box.current = {
      store,
      select: selector,
      eq: isEqual,
      held: undefined,
      shown: undefined,
      ready: false,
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
    if (
      b.ready &&
      b.seenGen === b.gen &&
      b.seenSelect === b.select &&
      b.seenEq === b.eq
    ) {
      return b.shown as S | T;
    }

    const state = proxied(store.getState(), store);
    if (!b.select) {
      b.shown = state;
      b.ready = true;
      b.seenGen = b.gen;
      b.seenSelect = b.select;
      b.seenEq = b.eq;
      return state;
    }

    const live = b.select(state);
    const custom = b.eq !== Object.is;
    if (b.ready && unchanged(b.held as S, live, b.eq, custom)) {
      b.seenGen = b.gen;
      b.seenSelect = b.select;
      b.seenEq = b.eq;
      return b.shown as S;
    }

    b.held = heldOf(live);
    b.shown = isObj(live) ? b.held : live;
    b.ready = true;
    b.seenGen = b.gen;
    b.seenSelect = b.select;
    b.seenEq = b.eq;
    return b.shown as S;
  };

  const subscribe = useCallback(
    (onChange: () => void) =>
      store.subscribe(
        () => {
          b.gen++;
          onChange();
        },
        { skipInitialCall: true }
      ),
    [store]
  );

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
