/**
 * Time-travel history for jods stores.
 *
 * Import from `jods/history` so apps that never use history pay 0 bytes
 * on the main `jods` entry (same pattern as `jods/stream`).
 *
 * Loading this entry also installs the computed-definition registry hook so
 * history can restore `computed()` properties during time travel.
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

import { ensureComputedRegistryInstalled } from "../core/computed-registry";

// Install eagerly when the history entry is imported (before user code that
// assigns computed properties), so definitions are recorded for time-travel.
ensureComputedRegistryInstalled();

export {
  history,
  History,
  type HistoryOptions,
  type HistoryEntry,
  type IHistory,
} from "../core/history";
