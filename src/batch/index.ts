/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 */
import type { Store } from "../core/store";
import { G, open, close, deliver, isOpen, storeOf, type StoreSource } from "../core/store/engine";

const { batches } = G;
const begin = (x: any): StoreSource => {
  const s = storeOf(x);
  if (!s) throw new TypeError("batch expects a jods store root");
  open(x);
  return s;
};
/** Opens a batch by hand, until its own commitBatch(). */
export function beginBatch<T extends object>(store: Store<T>): void {
  begin(store);
}
// Subscribers hear at the end of the outermost batch of their store.
/** Ends the batch that was opened last. */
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
  let failed = 1; // failed: `fn` threw
  try {
    const out = fn();
    failed = 0;
    return out;
  } finally {
    // A throw ends every batch this call opened, also `beginBatch()` of another store.
    if (failed) while (batches.length > at) close();
    else {
      const i = batches.lastIndexOf(s);
      if (i >= 0) batches.splice(i, 1);
      // Also when `fn` left a beginBatch() open, or ended the one around it with commitBatch().
      if (!inside || !batches.includes(s)) {
        s.u?.();
        deliver(s);
        s.q?.();
      }
    }
  }
}
