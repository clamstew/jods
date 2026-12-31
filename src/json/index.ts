import type { Store, StoreState } from "../core/store";
import { G, bare as raw, copiesOf, followed, isPlain, raw as part, storeOf, type Watcher } from "../core/store/engine";

const CV = Symbol.for("jods.cv"); // cv: computed

/** The last copy of an object. */
type Entry = {
  o: object; // o: the object
  c: any; // c: the copy
  old?: number; // old: it was written since
  in: Entry[] | false; // in: the same of the objects inside. false: something inside can change without a write
  up?: 1; // up: another copy has it inside, so a write to it makes that one old too
  r?: number; // r, ok: what clean() said last, and in which round
  ok?: boolean;
  by?: Mark; // by: old when someone has put the copy into a store and written to it. Then it is no copy any more
  of?: Mark; // of: the same, if `o` is a copy itself. Both are missing in what 6.2.3 and before have written
};
/** What is known of a copy. It has no link to the object: a copy of a copy of a copy would keep them all in memory. */
type Mark = { old?: number; up?: 1; of?: Mark };
let last: WeakMap<object, any>; // the Entry of an object, or the Mark of a copy
let quick: boolean; // quick: a part of a store, and nobody notes single values
let asks: Watcher | 0; // asks: who reads the whole store. It hears of all of it, and notes only what computed values and getters read
/** Is the last copy still right? Then nothing in it has to be looked at. */
const clean = (e: Entry): boolean => {
  if (e.old || !e.in || e.by?.old) return false;
  if (e.r !== G.round) {
    e.r = G.round;
    e.ok = false; // an object inside of itself: look at all of it
    e.ok = e.in.every(clean);
  }
  return e.ok!;
};
/**
 * A plain copy of a store, or of a part of it, with the values of computed keys.
 * Parts that did not change are the same objects as in the copy before, so treat it as read-only.
 */
export function json<T extends StoreState>(storeOrState: T | (T & Store<T>)): T {
  let v: any = storeOrState;
  // Nothing was written since: the same copy. Someone who listens has to read it all.
  const o = raw(v), s = storeOf(v), w: Watcher | 0 = s && G.cur, kept = !G.cur && o && o !== v, was = kept && all.get(o);
  if (was && was[0] === G.gen) return was[1];
  if (o === v && typeof v?.getState === "function") v = v.getState(); // something else that works like a store
  last = copiesOf();
  const at = G.gen, before = quick, asked = asks;
  let out: any;
  if (w) {
    v.getState(); // so `w` hears of all of the store, or of its own one
    G.cur = null;
  }
  asks = w && followed(w, s!) === s ? w : 0;
  quick = !G.cur && o !== v;
  try {
    out = copy(v, new Map(), v);
  } finally {
    quick = before;
    asks = asked;
    if (w) G.cur = w;
  }
  if (kept) all.set(o, [at, out]);
  return out;
}
const all = new WeakMap<object, [gen: number, copy: any]>();
/** own: it comes from a computed value. What is not from a store there is given on as it is, such as a Date or an element. */
function copy(v: any, seen: Map<any, any>, root: any, own?: boolean | 0 | 1): any {
  if (typeof v !== "object" || !v) return v;
  if (own && !isPlain(raw(v))) return v;
  if (v instanceof Date) return v.toJSON();
  const o = raw(v);
  if (seen.has(o)) return seen.get(o);
  const e: Entry | undefined = last.get(o);
  if (quick && !own && e && clean(e)) return seen.set(o, e.c), e.c;
  const old = e?.c, list = Array.isArray(v), keys = list ? v : Object.keys(G.cur ? v : o), out: any = list ? [] : {}, n = keys.length;
  seen.set(o, out);
  let inside: Entry[] | false = quick && !own && isPlain(o) && []; // false: something inside can change without a write
  let was!: string[], alone = own && o === v, same = old && n === (list ? old : (was = Object.keys(old))).length;
  for (let i = 0; i < n; i++) {
    const k = list ? i : keys[i];
    const d: any = !list && (inside || asks) && Object.getOwnPropertyDescriptor(o, k), plain = d.value;
    let is: any, x: any;
    // Most values are numbers and texts: nothing to copy, and nobody to tell
    if (G.cur || plain == null || typeof plain === "function" || typeof plain === "object") {
      const live = d && (d.get || plain?.[CV]), notes = live && asks && !G.cur;
      if (notes) G.cur = asks;
      x = is = v[k];
      let by = own;
      // The same object in the same place, and its copy is still right.
      const next = !live && inside && e?.in && typeof is === "object" && is && e.in[inside.length];
      if (next && next.o === raw(is) && clean(next)) {
        x = next.c;
        (inside as Entry[]).push(next);
      } else {
        if (o[k] !== x && o[k]?.[CV]) by = 1;
        if (typeof x === "function" && x[CV]) {
          by = 1;
          x = x.call("set" in x ? v : root); // set: it was a `get`. Its `this` is the object that has it, also in a getState()
        }
        x = copy(G.cur ? x : part(x), seen, root, by); // nobody notes it: no need to go through the proxies. A store inside stays one: its getters need it as `this`
        if (notes) G.cur = null;
        if (inside) {
          if (by || typeof is === "function" || live) inside = false;
          else if (typeof is === "object" && is) {
            const entry = last.get(raw(is));
            if (entry && entry.c === x) {
              entry.up = 1;
              inside.push(entry);
            }
            else inside = false;
          }
        }
      }
    } else x = is = o[k]; // not `plain`: a proxy of the app can give another value
    out[k] = x;
    if (alone && !Object.is(x, is)) alone = false;
    if (same && !(Object.is(old[k], x) && (list ? i in old : was[i] === k))) same = false;
  }
  if (alone) return seen.set(o, v), v;
  if (same) {
    seen.set(o, old);
    if (inside) {
      e!.in = inside;
      e!.old = (e!.by || e!).old = 0;
    }
    return old;
  }
  if (e) {
    e.old = 1;
    if (e.up) G.round++;
  }
  const by: Mark = { up: 1 };
  by.of = by;
  last.set(o, { o, c: out, in: inside, up: e?.up, by, of: e?.of });
  last.set(out, by);
  return out;
}
