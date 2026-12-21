/**
 * Main jods entry: core reactive APIs only.
 *
 * Optional features are separate subpath entries so unused apps pay 0 bytes:
 * - `jods/history`: time-travel debugging
 * - `jods/persist`: state persistence
 * - `jods/persist/local`: lean localStorage persistence
 * - `jods/persist/session`: lean sessionStorage persistence
 * - `jods/persist/indexeddb`: lean IndexedDB persistence
 * - `jods/persist/adapters`: storage adapters
 * - `jods/sync`: bidirectional socket/BroadcastChannel sync
 * - `jods/stream`: one-way event streaming
 * - `jods/element`: minimal Web Components helper (`JodsElement`)
 * - `jods/h`: tiny hyperscript helper
 * - `jods/html`: tagged-template HTML
 * - `jods/list`: keyed list reconcile
 * - `jods/batch`: coalesced store updates
 * - `jods/react` / `jods/preact` / `jods/remix`: framework integrations
 * - `jods/zod`: Zod schema helpers
 */
export * from "./core";
export * from "./computed";
export * from "./diff";
export * from "./json";

// Export hooks
export { onUpdate } from "./life-cycle/on-update";

// Export types
export type {
  Subscriber,
  Unsubscribe,
  ComputeFunction,
  DiffResult,
  UnwrapComputedValue,
  UnwrapComputedStore,
} from "./types";
export type { ComputedValue } from "./computed";
export type { StoreData } from "./core";
