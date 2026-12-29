import { NODE, storeOf } from "../core/store/engine";

// short: plain object or array, the values core wraps and tracks by key
export const kind = (v: any) =>
  !v || typeof v != "object" ? 0 : Array.isArray(v) || (v = Object.getPrototypeOf(v)) == Object.prototype || !v;

// short: marks a key-set read, the same wake core records for ownKeys, has, and descriptors
export const K: any = /*#__PURE__*/ Symbol();
// short: marks a whole-store read, the same wake core records for toJSON and getState
const W: any = /*#__PURE__*/ Symbol();

export type TrackBox = { l: any[]; on: number };

// keyGen: core key generation, which moves when a string key is added or deleted
const keyGen = (o: any) => o[NODE]?.k ?? 0;
// short: follow the whole store, then its write count
const gen = (o: any) => (o.getState?.(), storeOf(o)?.n ?? 0);

function note(o: any, b: TrackBox) {
  // keyGen is O(1). map() asks has for every index, and ownKeys walks the array.
  if (b.on) b.l.push(o, K, keyGen(o));
}

/** Proxy that records property reads and key-set reads while `b.on` is set. */
export function track(o: any, b: TrackBox): any {
  return new Proxy(o, {
    get(_, k) {
      // sy: a user Symbol key is not tracked. Well-known symbols read as "Symbol.*".
      if (typeof k == "symbol") return b.on && k.description?.[6] != "." && ((b.l as any).sy = 1), Reflect.get(o, k);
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
  // seen: the last object whose key set this check read through the store proxy
  let seen: any;
  for (let i = 0; i < l.length; i += 3) {
    const o = l[i], k = l[i + 1];
    if (k === K) {
      if (o !== seen) {
        seen = o;
        Reflect.ownKeys(o);
      }
      if (keyGen(o) !== l[i + 2]) c = 1;
    } else if (k === W ? gen(o) !== l[i + 2] : !Object.is(o[k], l[i + 2])) c = 1;
  }
  return c;
}
