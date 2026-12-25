/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * State. Components are in `jods/element` with `jods/html`, saving in `jods/persist/local`,
 * undo in `jods/history`, several writes as one in `jods/batch`. Each has one file next to this one.
 */
// Named one by one, so nothing internal becomes public by accident.
export { store } from "./core";
export { computed, isComputed } from "./computed";
export { diff } from "./diff";
export { json } from "./json";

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
export type { Store, StoreState, StoreData } from "./core";
