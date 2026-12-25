import { StoreState } from "../core/store";
import { DiffResult } from "../types";
import type { History } from "./core";

/** One step. */
export interface HistoryEntry<T extends StoreState> {
  state: T;
  timestamp: number;
  diff?: DiffResult;
}

export interface HistoryOptions {
  /** 50 by default. The start counts too. */
  maxEntries?: number;
  /** Record changes. Default: true */
  active?: boolean;
  /** Above 0: all writes within this time are one step. Without it, see `history()`. */
  throttleMs?: number;
  debug?: boolean;
}

/** The public members of `History`. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface IHistory<T extends StoreState>
  extends Pick<History<T>, keyof History<T>> {}
