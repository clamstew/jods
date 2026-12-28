import { Store, StoreState } from "../../core/store";
import { NODE } from "../../core/store/engine";
import { json } from "../../json";
import { onUpdate } from "../../life-cycle/on-update";
import { getBasicHooks } from "../../utils/reactUtils";

/**
 * React hook to use JODS stores in components
 * Compatible with React 16.8+ and Preact
 *
 * @param store - The JODS store to subscribe to
 * @returns The store as plain data, with the values of its computed properties
 *
 * @example
 * ```jsx
 * import { useJods } from 'jods/react';
 * import { userStore } from './stores/user';
 *
 * function UserProfile() {
 *   const user = useJods(userStore);
 *
 *   return (
 *     <div>
 *       <h1>{user.fullName}</h1>
 *       <button onClick={() => userStore.isActive = !userStore.isActive}>
 *         Toggle Active Status
 *       </button>
 *     </div>
 *   );
 * }
 * ```
 */
export function useJods<T extends StoreState>(store: T & Store<T>): T {
  const { useState, useEffect } = getBasicHooks();
  // The cached copy: what did not change stays the same object, so React.memo and the React Compiler see what changed (#637).
  const [state, setState] = useState<T>(() => json(store) as T);
  useEffect(() => {
    const { s } = (store as any)[NODE], hear = () => setState(json(store) as T);
    const stop = onUpdate(store, hear);
    // Inside of the write too: React puts the old text back into a field when `onChange` is done, and then the caret jumps.
    (s.e ||= new Set()).add(hear);
    return () => {
      s.e.delete(hear);
      stop();
    };
  }, [store]);
  return state;
}
