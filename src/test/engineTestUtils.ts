/**
 * The only places where tests look inside the core: to see that nothing is left behind.
 */
import { storeOf, top } from "../core/store/engine";
import { commitBatch, isBatchActive } from "../batch";

/** Ends every batch that a test left open. */
export function resetBatchState(): void {
  while (isBatchActive()) commitBatch();
}

/** How many listen to this store. Since 7.0 no object and no key has a list of its readers. */
export function readersOf(s: object): number {
  return top(storeOf(s)!).w.size;
}
