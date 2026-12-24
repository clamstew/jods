import { useEffect, useState } from "preact/hooks";
import {
  persist,
  clearPersisted,
  type PersistOptions,
  type PersistStorage,
  type PersistOperation,
} from "../../persist";
import type { StoreState, Store } from "../../core";

/**
 * Preact hook for persisting a jods store.
 *
 * @param storage - The storage adapter to use
 * @param storeOrStores - The store(s) to persist
 * @param options - Optional persist configuration
 * @returns Object with loading state, error state, and clear function
 *
 * @example
 * // Persist a store to localStorage
 * const { isLoading, error, clear } = usePersist(localStorage, todoStore);
 */
export function usePersist<T extends StoreState>(
  storage: PersistStorage,
  store: Store<T>,
  options?: PersistOptions<T>
): {
  isLoading: boolean;
  error: Error | null;
  clear: () => void | Promise<void>;
};

export function usePersist<T extends Record<string, any>>(
  storage: PersistStorage,
  stores: Store<any>[],
  options?: PersistOptions<T>
): {
  isLoading: boolean;
  error: Error | null;
  clear: () => void | Promise<void>;
};

export function usePersist<T extends Record<string, any>>(
  storage: PersistStorage,
  storeOrStores: Store<any> | Store<any>[],
  options?: PersistOptions<T>
): {
  isLoading: boolean;
  error: Error | null;
  clear: () => void | Promise<void>;
} {
  // Use state object to trigger re-renders and avoid extensibility issues
  const [state, setState] = useState<{
    isLoading: boolean;
    error: Error | null;
  }>({
    isLoading: true,
    error: null,
  });

  const update = (changes: Partial<typeof state>) =>
    setState((prev) => ({ ...prev, ...changes }));

  // Enhanced error handler that updates Preact state
  const enhancedOptions: PersistOptions<T> = {
    ...options,
    onError: (err: Error, operation: PersistOperation) => {
      update({ error: err });
      options?.onError?.(err, operation);
    },
  };

  // Function to clear persisted data
  const clear = () => {
    return clearPersisted(storage, options?.key);
  };

  // Set up persistence on mount
  useEffect(() => {
    // Only run in browser environment
    if (typeof window === "undefined") {
      update({ isLoading: false });
      return;
    }

    let stop: (() => void) | undefined;
    let gone = false;
    const result = persist(
      storage,
      storeOrStores as Store<any>[],
      enhancedOptions
    );

    if (result instanceof Promise) {
      // Handle async storage
      result
        .then((cleanup) => {
          // Unmounted while the store was loading
          if (gone) return cleanup();
          stop = cleanup;
          update({ isLoading: false });
        })
        .catch((err) => {
          update({ isLoading: false, error: err });
        });
    } else {
      // Handle sync storage
      stop = result;
      update({ isLoading: false });
    }

    // Cleanup on unmount
    return () => {
      gone = true;
      stop?.();
    };
  }, [storage, storeOrStores]);

  // Always return a fresh object that's guaranteed to be extensible
  // This avoids the "Cannot add property __, object is not extensible" error in Preact
  return {
    ...state,
    clear,
  };
}
