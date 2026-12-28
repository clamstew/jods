export interface HistoryOptions {
  /** 50 by default. */
  maxEntries?: number;
  /** One step for all changes within this time, counted from the first one. */
  throttleMs?: number;
  /** Record changes. Default: true */
  active?: boolean;
}
