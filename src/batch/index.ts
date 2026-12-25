/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * Optional batch helpers (`jods/batch`).
 *
 * Import from `jods/batch` so apps that never batch pay 0 bytes on the main
 * `jods` entry.
 *
 * @example
 * ```ts
 * import { store } from "jods";
 * import { batch } from "jods/batch";
 *
 * const user = store({ name: "Ada", age: 36 });
 * batch(user, () => {
 *   user.name = "Grace";
 *   user.age = 40;
 * });
 * ```
 *
 * @packageDocumentation
 */
import type { Store } from "../core/store";
import { G, open, close, deliver, isOpen, isPlain, storeOf, type StoreSource } from "../core/store/engine";

const { batches } = G;
/** Of what is inside a state, for `previous`: writes change those objects in place. */
const copy = (v: any, seen = new Map<any, any>()): any => {
  if (!v || typeof v !== "object" || !isPlain(v) || storeOf(v)) return v;
  if (seen.has(v)) return seen.get(v);
  const out = Array.isArray(v) ? [] : Object.create(Object.getPrototypeOf(v));
  seen.set(v, out);
  for (const k of Reflect.ownKeys(v)) {
    const d = Object.getOwnPropertyDescriptor(v, k)!;
    if (!d.get) Object.defineProperty(out, k, { ...d, value: copy(d.value, seen) });
  }
  return out;
};
/** Opens a batch. For subscribers that look at `previous` it is copied before the first write to something inside. */
const begin = (x: any): StoreSource => {
  const s = storeOf(x);
  if (!s) throw new TypeError("batch expects a jods store root");
  if (!batches.includes(s))
    s.q = () => {
      const made = new Map<any, any>();
      for (const w of s.looks) {
        if (!made.has(w.p)) made.set(w.p, copy(w.p));
        w.p = made.get(w.p);
      }
      s.q = undefined;
    };
  open(x);
  return s;
};
/** Opens a batch by hand. Each one needs its own commitBatch(). */
export function beginBatch<T extends object>(store: Store<T>): void {
  begin(store);
}
/** Ends the batch that was opened last. Subscribers hear at the end of the outermost one of their store. */
export function commitBatch(): void {
  close();
}
/** Is a batch open, of any store? */
export function isBatchActive(): boolean {
  return isOpen();
}
/**
 * The subscribers of `store` hear once of the writes in `fn`, at the end. Returns what `fn` returns.
 * If `fn` throws, they hear of what it wrote until then, and the error goes on.
 */
export function batch<T extends object, R>(store: Store<T>, fn: () => R): R {
  const at = batches.length, inside = batches.includes(storeOf(store)!), s = begin(store);
  try {
    return fn();
  } catch (e) {
    // What `fn` opened on this store and did not end.
    for (let i = batches.length; --i > at; ) if (batches[i] === s) batches.splice(i, 1);
    throw e;
  } finally {
    const i = batches.lastIndexOf(s);
    if (i >= 0) batches.splice(i, 1);
    // Also when `fn` left a beginBatch() open, or ended the one around it with commitBatch().
    if (!inside || !batches.includes(s)) deliver(s);
  }
}
