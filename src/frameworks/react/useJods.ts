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

type StoreOf<T extends StoreState> = T & Store<T>;

/**
 * React hook for a Jods store. Uses `useSyncExternalStore` for tear-free
 * concurrent rendering and SSR (`getServerSnapshot`).
 *
 * Optional `selector` / `isEqual` (default `Object.is`) skip re-renders when
 * the selected slice is unchanged. Cached references stay stable when
 * `isEqual` reports no change, so selectors that return new objects are safe.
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
    value: S | undefined;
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
      value: undefined,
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

  const getSnapshot = (): S => {
    if (
      b.ready &&
      b.seenGen === b.gen &&
      b.seenSelect === b.select &&
      b.seenEq === b.eq
    ) {
      return b.value as S;
    }
    const next = (
      b.select ? b.select(proxied(store.getState(), store)) : proxied(store.getState(), store)
    ) as S;
    if (b.ready && b.eq(b.value as S, next)) {
      b.seenGen = b.gen;
      b.seenSelect = b.select;
      b.seenEq = b.eq;
      return b.value as S;
    }
    b.value = next;
    b.ready = true;
    b.seenGen = b.gen;
    b.seenSelect = b.select;
    b.seenEq = b.eq;
    return next;
  };

  const subscribe = useCallback(
    (onChange: () => void) =>
      store.subscribe(() => {
        b.gen++;
        onChange();
      }),
    [store]
  );

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
