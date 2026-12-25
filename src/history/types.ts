import { StoreState } from "../core/store";
import { DiffResult } from "../types";

/**
 * History entry storing a state snapshot with timestamp and diff info
 */
export interface HistoryEntry<T extends StoreState> {
  state: T;
  timestamp: number;
  diff?: DiffResult;
}

/**
 * Configuration options for history module
 */
export interface HistoryOptions {
  /** The start counts too. Default: 50 */
  maxEntries?: number;
  /**
   * When true, record store changes for time-travel.
   * @default true
   */
  active?: boolean;
  /**
   * Coalesce rapid store mutations into one history entry per window.
   * `<= 0`, omitted, or non-finite values record immediately and use no timers.
   * What someone types into a field is then one entry, until a pause of a second
   * or until anything else is written.
   * When `> 0`, mutations inside the window are held and the latest state is
   * recorded when the window elapses. Navigation (`undo` / `redo` /
   * `travelTo`) and `clear()` flush a pending window first; `destroy()` drops it.
   */
  throttleMs?: number;
  debug?: boolean;
}

/**
 * History interface defining time-travel capabilities
 */
export interface IHistory<T extends StoreState> {
  travelTo(index: number): void;
  /** Undo the last change. Does nothing when there is nothing to undo. */
  undo(): void;
  /** Redo what `undo()` took back. Does nothing when there is nothing to redo. */
  redo(): void;
  /** @deprecated Use `undo()`. This name goes away in jods 5. */
  back(): void;
  /** @deprecated Use `redo()`. This name goes away in jods 5. */
  forward(): void;
  getEntries(): HistoryEntry<T>[];
  getCurrentIndex(): number;
  /**
   * Current index in the entry list. Reading this inside `JodsElement.render()`,
   * `computed()`, or `onUpdate()` tracks history navigation.
   */
  readonly currentIndex: number;
  /**
   * History entries. Same live array as `getEntries()`, not a snapshot.
   * Reading this tracks history navigation.
   */
  readonly entries: HistoryEntry<T>[];
  /** True when `undo()` has something to undo. Reactive like `currentIndex`. */
  readonly canUndo: boolean;
  /** True when `redo()` has something to redo. Reactive like `currentIndex`. */
  readonly canRedo: boolean;
  /** @deprecated Use `canUndo`. This name goes away in jods 5. */
  readonly canBack: boolean;
  /** @deprecated Use `canRedo`. This name goes away in jods 5. */
  readonly canForward: boolean;
  /**
   * End the open step now, so the next write starts a new one: typed text, or
   * the changes that `throttleMs` holds.
   */
  flush(): void;
  clear(): void;
  destroy(): void;
}
