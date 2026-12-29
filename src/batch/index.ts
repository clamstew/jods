/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * Nobody needs this to write several values: who listens hears once of all that one handler writes.
 * It is there for code that goes on with what they did, for example to put the focus into a field that `fn` has shown.
 */
import type { Store } from "../core/store";
import { flush, storeOf } from "../core/store/engine";

let open = 0;
/** Opens a batch by hand, until its own commitBatch(). */
export function beginBatch<T extends object>(store: Store<T>): void {
  if (!storeOf(store)) throw new TypeError("batch expects a jods store root");
  open++;
}
/** Ends the batch that was opened last. After the outermost one, everybody has heard, and the page is drawn. */
export function commitBatch(): void {
  if (open && !--open) flush();
}
/** Is a batch open, of any store? */
export function isBatchActive(): boolean {
  return !!open;
}
/** Runs `fn` and gives back its result. Everybody who listens hears of the writes in it at its end, and not after all of your code. */
export function batch<T extends object, R>(store: Store<T>, fn: () => R): R {
  beginBatch(store);
  const mine = open;
  try {
    return fn();
  } catch (e) {
    open = mine; // what was begun in it ends too
    throw e;
  } finally {
    commitBatch();
  }
}
