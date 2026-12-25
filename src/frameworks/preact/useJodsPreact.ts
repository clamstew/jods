import { useState, useEffect, useRef } from "preact/hooks";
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
  !!v && typeof v == "object" && (Array.isArray(v) || (v = Object.getPrototypeOf(v)) == Object.prototype || !v);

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
  const selRef = useRef(sel);
  const eqRef = useRef(eq);
  const cache = useRef<{ store: typeof store; held: any; shown: any } | null>(null);
  selRef.current = sel;
  eqRef.current = eq;

  const read = () => {
    const state = proxied(store.getState(), store);
    const select = selRef.current;
    if (!select) return state as T;
    const live = select(state);
    const prev = cache.current;
    if (prev && prev.store === store && (eqRef.current !== Object.is ? eqRef.current(prev.held, live) : same(prev.held, live)))
      return prev.shown as S;
    const shown = kind(live) ? clone(live) : live;
    cache.current = { store, held: shown, shown };
    return shown as S;
  };

  const [, bump] = useState(0);
  useEffect(() => {
    const sync = () => {
      const before = cache.current?.shown;
      const next = read();
      if (!selRef.current || !Object.is(before, next)) bump((n) => n + 1);
    };
    sync();
    return store.subscribe(sync, { skipInitialCall: true });
  }, [store]);

  return read();
}
