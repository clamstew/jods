// @ts-nocheck
import { batch as run, open, close, isOpen, storeOf } from "../core/store/engine";
const root = (s) => {
  const n = s?.[Symbol.for("jods.n")];
  if (!n || n.s.x !== n) throw new TypeError("batch expects a jods store root");
};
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
/** Subscribers hear about the writes in `fn` once, at the end. */
export const batch = (s, fn) => (root(s), run(s, fn, copy));
export const beginBatch = (s) => (root(s), open(s, copy));
export const commitBatch = close;
export const isBatchActive = () => isOpen();
