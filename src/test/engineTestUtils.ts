/**
 * The only places where tests look inside the core: to see that nothing is left behind.
 */
import { G, storeOf } from "../core/store/engine";
import { commitBatch, isBatchActive } from "../batch";

/** Ends every batch that a test left open. */
export function resetBatchState(): void {
  while (isBatchActive()) commitBatch();
}

/** How many readers the store, everything in it and the computed values in it have. */
export function readersOf(s: object): number {
  const root = storeOf(s)!, seen = new Set<object>();
  let count = 0;
  const look = (l: any[], w: object): void => {
    for (let i = 0; i < l.length; i += 3) {
      if (l[i].fn && !seen.has(l[i])) {
        seen.add(l[i]);
        look(l[i].l, w);
      }
      if (l[i].s === root) count++;
    }
  };
  for (const w of new Set([...root.w, ...G.els]))
    if (w.on) {
      seen.clear();
      look(w.l, w);
    }
  return count;
}
