import { NODE, storeOf } from "../core/store/engine";

// short: plain object or array, the values core wraps and tracks by key
export const kind = (v: any) =>
  !v || typeof v != "object" ? 0 : Array.isArray(v) || (v = Object.getPrototypeOf(v)) == Object.prototype || !v;

// short: marks a key-set read, the same wake core records for ownKeys, has, and descriptors
const K: any = /*#__PURE__*/ Symbol();
// short: marks a whole-store read, the same wake core records for toJSON and getState
const W: any = /*#__PURE__*/ Symbol();

export type TrackBox = { l: any[]; on: number };

// short: read the key set, then core's key generation, which moves when any key is added or deleted
const keys = (o: any) => (Reflect.ownKeys(o), o[NODE]?.k ?? 0);
// short: follow the whole store, then its write count
const gen = (o: any) => (o.getState?.(), storeOf(o)?.n ?? 0);

function note(o: any, b: TrackBox) {
  if (b.on) b.l.push(o, K, keys(o));
}

/** Proxy that records property reads and key-set reads while `b.on` is set. */
export function track(o: any, b: TrackBox): any {
  return new Proxy(o, {
    get(_, k) {
      if (typeof k == "symbol") return Reflect.get(o, k);
      const v = o[k as any];
      if (typeof v == "function") {
        // Core does not record the method itself. toJSON and getState follow the whole store.
        if (b.on && (k == "toJSON" || k == "getState") && storeOf(o)) b.l.push(o, W, gen(o));
        return v;
      }
      if (b.on) b.l.push(o, k, v);
      return kind(v) ? track(v, b) : v;
    },
    has(_, k) {
      return note(o, b), k in o;
    },
    getOwnPropertyDescriptor(_, k) {
      return note(o, b), Reflect.getOwnPropertyDescriptor(o, k);
    },
    ownKeys() {
      return note(o, b), Reflect.ownKeys(o);
    },
  });
}

/** True when a recorded read is different now. Reads every entry so the caller stays subscribed. */
export function changed(l: any[]) {
  let c = 0;
  for (let i = 0; i < l.length; i += 3) {
    const o = l[i], k = l[i + 1];
    if (k === K ? keys(o) !== l[i + 2] : k === W ? gen(o) !== l[i + 2] : !Object.is(o[k], l[i + 2])) c = 1;
  }
  return c;
}
