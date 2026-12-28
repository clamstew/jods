import { useState, useEffect } from "preact/hooks";
import { Store, StoreState } from "../../core/store";
import { NODE } from "../../core/store/engine";
import { json } from "../../json";
import { onUpdate } from "../../life-cycle/on-update";

/**
 * Preact-specific hook to subscribe to a Jods store and get its state.
 * Automatically resolves computed properties when accessed.
 *
 * @param store The store to subscribe to
 * @returns The store as plain data, with the values of its computed properties
 */
export function useJods<T extends StoreState>(store: T & Store<T>): T {
  const [state, setState] = useState<T>(() => json(store) as T);
  useEffect(() => {
    const { s } = (store as any)[NODE], hear = () => setState(json(store) as T);
    const stop = onUpdate(store, hear);
    (s.e ||= new Set()).add(hear); // inside of the write too, see `useJods` for React
    return () => {
      s.e.delete(hear);
      stop();
    };
  }, [store]);
  return state;
}
