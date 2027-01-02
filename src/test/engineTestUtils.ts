/**
 * The only places where tests look inside the core: to see that nothing is left behind.
 */
import { flush, G, storeOf, top } from "../core/store/engine";
import { commitBatch, isBatchActive } from "../batch";

/** Ends every batch that a test left open. */
export function resetBatchState(): void {
  while (isBatchActive()) commitBatch();
}

/** How many listen to this store. Since 7.0 no object and no key has a list of its readers. */
export function readersOf(s: object): number {
  return top(storeOf(s)!).w.size;
}

/** What is printed while `fn` runs and everybody hears of it. Since 7.0 an error in a subscriber goes to the console, not out of the write. */
export function printed(fn: () => void): string {
  const said: string[] = [];
  const { error } = console;
  console.error = (...x) => void said.push(x.map(String).join(" "));
  try {
    fn();
    flush();
  } finally {
    console.error = error;
  }
  return said.join("\n");
}

/** How many elements listen. They are not in the lists of the stores that they read. */
export const elementsThatListen = (): number => G.page.w.size;
