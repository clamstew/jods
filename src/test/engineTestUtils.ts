/**
 * The only places where tests look inside the core: to see that nothing is left behind.
 */
import { bare, NODE, storeOf } from "../core/store/engine";
import { commitBatch, isBatchActive } from "../batch";

/** Ends every batch that a test left open. */
export function resetBatchState(): void {
  while (isBatchActive()) commitBatch();
}

/** How many readers the store, everything in it and the computed values in it have. */
export function readersOf(s: object): number {
  const root = storeOf(s)!;
  const seen = new Set<object>();
  let count = root.w.size + root.looks.size + (root.k?.size ?? 0);
  const look = (x: any): void => {
    const o = bare(x);
    if (typeof x === "function" && x.w instanceof Set) count += x.w.size;
    if (!o || typeof o !== "object" || seen.has(o)) return;
    seen.add(o);
    count += x[NODE]?.w.size ?? 0;
    // A part of a store becomes a proxy when it is read. Descriptors, so that no getter runs.
    for (const key of Object.keys(o)) {
      const { value } = Object.getOwnPropertyDescriptor(o, key)!;
      look(typeof value === "object" && value && !storeOf(value) ? root.wrap(value) : value);
    }
  };
  look(s);
  return count;
}
