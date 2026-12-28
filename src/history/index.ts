import { History } from "./core";
import type { HistoryOptions } from "./types";

/** Undo and redo for a store. What one turn of your code writes is one step. */
export const history = <T>(store: T, options?: HistoryOptions): History<T> => new History<T>(store, options);
export type { HistoryOptions };
export { History };
