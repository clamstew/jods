import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Store, StoreState } from "../../core/store";
import { onUpdate } from "../../life-cycle/on-update";

// short: plain object or array, the values core wraps and tracks by key
const kind = (v: any) =>
  !v || typeof v != "object" ? 0 : Array.isArray(v) || (v = Object.getPrototypeOf(v)) == Object.prototype || !v;

function track(obj: any, log: any[]): any {
  return new Proxy(obj, {
    get(_, key) {
      if (typeof key == "symbol") return Reflect.get(obj, key);
      const value = obj[key as any];
      log.push(obj, key, value);
      return kind(value) ? track(value, log) : value;
    },
  });
}

/**
 * Preact hook for a Jods store. Reads are tracked the same way core tracks
 * them: the component re-renders only when a value it read has changed.
 * The read list from a render is kept only after that render commits.
 */
export function useJods<T extends StoreState>(store: T & Store<T>): T {
  const ref = useRef<any>(null);
  const box = ref.current || (ref.current = { log: [] });
  const [, bump] = useState(0);
  const log: any[] = [];

  useLayoutEffect(() => {
    box.log = log;
    box.off?.();
    let first = 1;
    box.off = onUpdate(store, () => {
      const seen = box.log;
      let stale = 0;
      for (let i = 0; i < seen.length; i += 3) {
        const now = seen[i][seen[i + 1]];
        if (!Object.is(now, seen[i + 2])) stale = 1;
        seen[i + 2] = now;
      }
      if (first) {
        first = 0;
        if (stale) bump((n: number) => n + 1);
        return;
      }
      bump((n: number) => n + 1);
    });
    return () => box.off?.();
  });

  return track(store, log) as T;
}
