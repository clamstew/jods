// @ts-nocheck
import { cur, gen, bare as raw } from "../core/store/engine";
const last = new WeakMap(); // the copy that was made last of each object
/** A plain copy, with the values of computed keys. Parts that did not change are the same objects as in the copy before. */
export function json(v) {
  // Nothing was written since: the same copy. Someone who listens has to read it all.
  const o = raw(v), was = !cur && o !== v && all.get(o);
  if (was && was[0] === gen) return was[1];
  if (o === v && typeof v?.getState === "function") v = v.getState(); // something else that works like a store
  const at = gen, out = copy(v, new Map(), v);
  if (!cur && o !== v) all.set(o, [at, out]);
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
  const old = last.get(o), list = Array.isArray(v), keys = list ? v : Object.keys(v), out = list ? [] : {}, n = keys.length;
  seen.set(o, out);
  let was, alone = own && o === v, same = old && n === (list ? old : (was = Object.keys(old))).length;
  for (let i = 0; i < n; i++) {
    const k = list ? i : keys[i];
    const is = v[k];
    let x = is, by = own;
    if (o[k] !== x && o[k]?.[Symbol.for("jods.cv")]) by = 1;
    if (typeof x === "function" && x[Symbol.for("jods.cv")]) (by = 1), (x = x.call(root));
    out[k] = x = copy(cur ? x : raw(x), seen, root, by); // nobody listens: no need to go through the proxies
    if (alone && !Object.is(x, is)) alone = false;
    if (same && !(Object.is(old[k], x) && (list ? i in old : was[i] === k))) same = false;
  }
  if (alone) return seen.set(o, v), v;
  if (same) return seen.set(o, old), old;
  last.set(o, out);
  return out;
}
