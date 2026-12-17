/**
 * Time-travel history for jods stores.
 *
 * Import from `jods/history` so apps that never use history pay 0 bytes
 * on the main `jods` entry (same pattern as `jods/stream`).
 *
 * @example
 * ```ts
 * import { store } from "jods";
 * import { history } from "jods/history";
 *
 * const counter = store({ count: 0 });
 * const counterHistory = history(counter);
 * counter.count++;
 * counterHistory.back();
 * ```
 *
 * @packageDocumentation
 */
export {
  history,
  History,
  type HistoryOptions,
  type HistoryEntry,
  type IHistory,
} from "../core/history";
