import { useState, useEffect } from "preact/hooks";
import { Store, StoreState } from "../../core/store";
import { isComputed } from "../../core/computed-value";

/**
 * Preact hook to subscribe to a Jods store with automatic fine-grained read tracking.
 * Only re-renders when a property read during render actually changes.
 * Automatically resolves computed properties when accessed.
 */
export function useJods<T extends StoreState>(store: T & Store<T>): T {
  // r: reads ([path0, val0, ...]), u: update (trigger re-render), c: computed-resolved value
  const [r] = useState<any[]>([]),
    [, u] = useState<any>(),
    c = (v: any) => (isComputed(v) ? v.call(store) : v);

  useEffect(
    () =>
      store.subscribe(
        () => {
          // Keep watching the whole store so early returns or new conditional reads never drop keys
          store.getState();
          if (!r.length) return u({});
          for (let i = 0; i < r.length; i += 2) {
            let x: any = store;
            for (const k of r[i]) x = x?.[k];
            if (!Object.is(c(x), r[i + 1])) return u({});
          }
        },
        { skipInitialCall: true }
      ),
    [store]
  );

  // t: track proxy
  const t = (o: any, p: PropertyKey[]): any =>
    new Proxy(o, {
      get(_, k) {
        if (typeof k === "symbol") return o[k];
        const n = p.concat(k),
          v = c(o[k]);
        r.push(n, v);
        return v && typeof v === "object" ? t(v, n) : v;
      },
    });

  r.length = 0;
  return t(store, []);
}
