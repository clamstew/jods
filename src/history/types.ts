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
  maxEntries?: number;
  /**
   * When true, record store changes for time-travel.
   * @default true
   */
  active?: boolean;
  /**
   * Coalesce rapid store mutations into one history entry per window.
   * `<= 0`, omitted, or non-finite values record immediately and use no timers.
   * When `> 0`, mutations inside the window are held and the latest state is
   * recorded when the window elapses. Navigation (`back` / `forward` /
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
  back(): void;
  forward(): void;
  getEntries(): HistoryEntry<T>[];
  getCurrentIndex(): number;
  clear(): void;
  destroy(): void;
}
