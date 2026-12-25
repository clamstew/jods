import { useState, useEffect } from "preact/hooks";
import { Store, StoreState } from "../../core/store";
import { isComputed } from "../../core/computed-value";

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
 * Preact hook for a Jods store. Optional `selector` / `isEqual` (default
 * `Object.is`) skip re-renders when the selected slice is unchanged.
 */
export function useJods<T extends StoreState>(store: StoreOf<T>): T;
export function useJods<T extends StoreState, S>(
  store: StoreOf<T>,
  selector: (state: T) => S,
  isEqual?: (a: S, b: S) => boolean
): S;
export function useJods<T extends StoreState, S>(
  store: StoreOf<T>,
  sel?: (state: T) => S,
  eq: (a: S, b: S) => boolean = Object.is
): T | S {
  const [v, set] = useState<S>(() => {
    const s = proxied(store.getState(), store);
    return (sel ? sel(s) : s) as S;
  });

  useEffect(() => {
    // subscribe() runs the listener once immediately, so selector changes re-sync.
    return store.subscribe(() => {
      const s = proxied(store.getState(), store);
      const n = (sel ? sel(s) : s) as S;
      set((p) => (eq(p, n) ? p : n));
    });
  }, [store, sel, eq]);

  return v;
}
