// @ts-nocheck
import { G, open, close, deliver, isOpen, storeOf } from "../core/store/engine";
const { batches } = G;
/** Of what is inside a state, for `previous`: writes change those objects in place. */
const copy = (v, seen = new Map()) => {
  const p = v && typeof v === "object" && Object.getPrototypeOf(v);
  if (!v || typeof v !== "object" || (p && p !== Object.prototype && !Array.isArray(v)) || storeOf(v)) return v;
  if (seen.has(v)) return seen.get(v);
  const out = Array.isArray(v) ? [] : Object.create(p);
  seen.set(v, out);
  for (const k of Reflect.ownKeys(v)) {
    const d = Object.getOwnPropertyDescriptor(v, k);
    if (!d.get) Object.defineProperty(out, k, { ...d, value: copy(d.value, seen) });
  }
  return out;
};
/** Opens a batch. For subscribers that look at `previous` it is copied before the first write to something inside. */
export const beginBatch = (x) => {
  const s = storeOf(x);
  if (!s) throw new TypeError("batch expects a jods store root");
  if (!batches.includes(s))
    s.q = () => {
      const made = new Map();
      for (const w of s.looks) made.has(w.p) || made.set(w.p, copy(w.p)), (w.p = made.get(w.p));
      s.q = undefined;
    };
  open(x);
  return s;
};
export const commitBatch = close;
export const isBatchActive = () => isOpen();
/** The subscribers of the store `x` hear once of the writes in `fn`, at the end. */
export const batch = (x, fn) => {
  const inside = batches.includes(storeOf(x)), at = batches.length, s = beginBatch(x);
  try {
    return fn();
  } catch (e) {
    // What `fn` opened on this store and did not end.
    for (let i = batches.length; --i > at; ) if (batches[i] === s) batches.splice(i, 1);
    throw e;
  } finally {
    const i = batches.lastIndexOf(s);
    if (i >= 0) batches.splice(i, 1);
    if (!inside) deliver(s); // also when `fn` left a beginBatch() open
  }
};
