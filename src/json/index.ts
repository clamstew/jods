// @ts-nocheck
import { G, bare as raw, copiesOf } from "../core/store/engine";
// object -> { o: it, c: the copy, old: it was written since, in: the same of the objects inside }
let last, quick; // quick: a part of a store, and nobody listens
/** Is the last copy still right? Then nothing in it has to be looked at. */
const clean = (e) => {
  if (e.old || !e.in) return false;
  if (e.r !== G.round) {
    (e.r = G.round), (e.ok = false); // an object inside of itself: look at all of it
    e.ok = e.in.every(clean);
  }
  return e.ok;
};
/** A plain copy, with the values of computed keys. Parts that did not change are the same objects as in the copy before. */
export function json(v) {
  // Nothing was written since: the same copy. Someone who listens has to read it all.
  const o = raw(v), was = !G.cur && o !== v && all.get(o);
  if (was && was[0] === G.gen) return was[1];
  if (o === v && typeof v?.getState === "function") v = v.getState(); // something else that works like a store
  last = copiesOf();
  G.round++;
  const at = G.gen, before = quick;
  let out;
  quick = !G.cur && o !== v;
  try {
    out = copy(v, new Map(), v);
  } finally {
    quick = before;
  }
  if (!G.cur && o !== v) all.set(o, [at, out]);
  return out;
}
const all = new WeakMap();
const isPlain = (v, p = Object.getPrototypeOf(v)) => Array.isArray(v) || !p || p === Object.prototype;
/** own: it comes from a computed value. What is not from a store there is given on as it is, such as a Date or an element. */
function copy(v, seen, root, own) {
  if (typeof v !== "object" || !v) return v;
  if (own && !isPlain(raw(v))) return v;
  if (v instanceof Date) return v.toJSON();
  const o = raw(v);
  if (seen.has(o)) return seen.get(o);
  const e = last.get(o);
  if (quick && !own && e && clean(e)) return seen.set(o, e.c), e.c;
  const old = e?.c, list = Array.isArray(v), keys = list ? v : Object.keys(v), out = list ? [] : {}, n = keys.length;
  seen.set(o, out);
  let inside = quick && !own && isPlain(o) && []; // false: something inside can change without a write
  let was, alone = own && o === v, same = old && n === (list ? old : (was = Object.keys(old))).length;
  for (let i = 0; i < n; i++) {
    const k = list ? i : keys[i];
    const is = v[k];
    let x = is, by = own;
    // The same object in the same place, and its copy is still right.
    const next = inside && e?.in && typeof is === "object" && is && e.in[inside.length];
    if (next && next.o === raw(is) && clean(next)) {
      out[k] = next.c;
      inside.push(next);
      if (same && !(Object.is(old[k], next.c) && (list ? i in old : was[i] === k))) same = false;
      continue;
    }
    if (o[k] !== x && o[k]?.[Symbol.for("jods.cv")]) by = 1;
    if (typeof x === "function" && x[Symbol.for("jods.cv")]) (by = 1), (x = x.call(root));
    out[k] = x = copy(G.cur ? x : raw(x), seen, root, by); // nobody listens: no need to go through the proxies
    if (inside) {
      if (by || typeof is === "function" || (!list && Object.getOwnPropertyDescriptor(o, k)?.get)) inside = false;
      else if (typeof is === "object" && is) {
        const entry = last.get(raw(is));
        entry && entry.c === x ? inside.push(entry) : (inside = false);
      }
    }
    if (alone && !Object.is(x, is)) alone = false;
    if (same && !(Object.is(old[k], x) && (list ? i in old : was[i] === k))) same = false;
  }
  if (alone) return seen.set(o, v), v;
  if (same) {
    seen.set(o, old);
    if (inside) (e.in = inside), (e.old = 0);
    return old;
  }
  if (e) e.old = 1;
  last.set(o, { o, c: out, in: inside });
  return out;
}
