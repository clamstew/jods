export { persist } from "./core";
export {
  clearPersisted,
  getPersisted,
  isPersistAvailable,
} from "./storage";
export {
  isPersistStorage,
  isPersisted,
  getPersistMeta,
  defaultErrorHandler, // Exporting for customization
} from "./utils";
export {
  NEVER_PERSIST,
  ALWAYS_PERSIST,
} from "./marks"; // not only in the filter: `user[undefined] = ["password"]` would save it
export type {
  PersistStorage,
  PersistOperation,
  VersionedState,
  PersistOptions,
  PersistMeta,
  PersistFilter,
} from "./types";

// Storage adapters live at `jods/persist/adapters` so the persist entry
// stays lean for consumers that only need localStorage/sessionStorage.
