/**
 * React integration for JODS
 *
 * This file is separated from the main package to avoid
 * requiring React as a dependency for non-React users.
 *
 * @example
 * ```jsx
 * import { store } from 'jods';
 * import { useJods } from 'jods/react';
 *
 * const userStore = store({ name: 'Burt Macklin' });
 *
 * function UserProfile() {
 *   const name = useJods(userStore, (s) => s.name);
 *   return <div>{name}</div>;
 * }
 * ```
 */

// Re-export core functionality
export { store } from "../../core";
export { computed, isComputed } from "../../computed";
export { json } from "../../json";
export { diff } from "../../diff";
export { onUpdate } from "../../life-cycle/on-update";
export type {
  Subscriber,
  Unsubscribe,
  ComputedValue,
  UnwrapComputedValue,
} from "../../types";
export type { Store, StoreState, StoreData } from "../../core";
export {
  persist,
  clearPersisted,
  getPersisted,
  isPersisted,
} from "../../persist";
export type {
  PersistOptions,
  PersistOperation,
  PersistStorage,
} from "../../persist/types";

// React-specific hooks
export { useJods } from "./useJods";
export { usePersist } from "./usePersist";

// Export debugger component
import { createDebugger } from "./debugger";
export { createDebugger };
