import { useState, useEffect, useRef } from "preact/hooks";
import { Store, StoreState } from "../../core/store";
import { isComputed } from "../../core/computed-value";
import { json } from "../../json";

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

const obj = (v: unknown) => v !== null && typeof v === "object";
const snap = <S,>(v: S): S => (obj(v) ? (json(v as StoreState) as S) : v);

type StoreOf<T extends StoreState> = T & Store<T>;

/**
 * Preact hook for a Jods store. Optional `selector` / `isEqual` (default
 * `Object.is`) skip re-renders when the selected slice is unchanged.
 * Object/array slices are snapshotted so in-place mutations re-render.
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
  const selRef = useRef(sel);
  const eqRef = useRef(eq);
  selRef.current = sel;
  eqRef.current = eq;
  const box = useRef({ store, held: 0 as unknown, shown: 0 as unknown, ready: 0 });
  if (box.current.store !== store) {
    box.current = { store, held: 0, shown: 0, ready: 0 };
  }

  const read = () => {
    const b = box.current;
    const state = proxied(store.getState(), store);
    const select = selRef.current;
    if (!select) {
      if (!b.ready) {
        b.shown = state;
        b.ready = 1;
      }
      return b.shown as T;
    }
    const live = select(state) as S;
    const next = snap(live);
    const cmp = eqRef.current;
    if (
      b.ready &&
      (cmp !== Object.is
        ? cmp(b.held as S, live)
        : obj(live) || obj(b.held)
          ? JSON.stringify(b.held) === JSON.stringify(next)
          : Object.is(b.held, next))
    )
      return b.shown as S;
    b.held = b.shown = next;
    b.ready = 1;
    return next;
  };

  const [, bump] = useState(0);
  useEffect(() => {
    const sync = () => {
      const before = box.current.shown;
      if (!selRef.current) box.current.ready = 0;
      if (before !== read()) bump((n) => n + 1);
    };
    sync();
    return store.subscribe(sync, { skipInitialCall: true });
  }, [store]);

  return read();
}
