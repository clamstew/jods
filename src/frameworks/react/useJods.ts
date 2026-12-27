import { Store, StoreState } from "../../core/store";
import { isComputed } from "../../core/computed-value";
import { getReact } from "../../utils/reactUtils";

type Box = { p: PropertyKey[][]; v: unknown[]; n: number };

/** useJods: auto fine-grained reads + useSyncExternalStore (React 18+). */
export function useJods<T extends StoreState>(store: T & Store<T>): T {
  const R = getReact(), b: Box = R.useRef({ p: [], v: [], n: 0 }).current;
  R.useSyncExternalStore(
    (cb: () => void) =>
      store.subscribe(() => {
        const { p, v } = b;
        if (!p.length) return (b.n++, cb());
        for (let i = 0; i < p.length; i++) {
          let x: any = store;
          for (let j = 0; j < p[i].length; j++) x = x?.[p[i][j]];
          if (isComputed(x)) x = x.call(store);
          if (!Object.is(x, v[i])) return (b.n++, cb());
        }
      }, { skipInitialCall: true }),
    () => b.n,
    () => b.n
  );
  b.p = [];
  b.v = [];
  return track(store, store, b, []) as T;
}

function track(o: any, root: any, b: Box, path: PropertyKey[]): any {
  return new Proxy(o, {
    get(_, k) {
      if (typeof k === "symbol") return Reflect.get(o, k);
      const next = path.concat(k as PropertyKey);
      let v = o[k as any];
      if (isComputed(v)) v = v.call(root);
      return b.p.push(next), b.v.push(v), v && typeof v === "object" ? track(v, root, b, next) : v;
    },
  });
}
