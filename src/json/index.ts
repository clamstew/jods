// @ts-nocheck
import { cur, raw } from "../core/store/engine";
const last = new WeakMap(); // the copy that was made last of each object
/** A plain copy, with the values of computed keys. Parts that did not change are the same objects as in the copy before. */
export function json(v, seen = new Map(), root = v) {
  if (typeof v !== "object" || !v) return v;
  if (v instanceof Date) return v.toJSON();
  const o = raw(v);
  if (seen.has(o)) return seen.get(o);
  const old = last.get(o), list = Array.isArray(v), keys = list ? v : Object.keys(v), out = list ? [] : {}, n = keys.length;
  seen.set(o, out);
  let was, same = old && n === (list ? old : (was = Object.keys(old))).length;
  for (let i = 0; i < n; i++) {
    const k = list ? i : keys[i];
    let x = v[k];
    if (typeof x === "function" && x[Symbol.for("jods.cv")]) x = x.call(root);
    out[k] = x = json(cur ? x : raw(x), seen, root); // nobody listens: no need to go through the proxies
    if (same && !(Object.is(old[k], x) && (list ? i in old : was[i] === k))) same = false;
  }
  if (same) return seen.set(o, old), old;
  last.set(o, out);
  return out;
}
