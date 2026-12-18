import { Store, StoreState } from "../../core/store";
import {
  getUseCallback,
  getUseRef,
  getUseSyncExternalStore,
} from "../../utils/reactUtils";
import {
  createTrackNode,
  createTrackingProxy,
  hasTrackedChange,
  refreshTrackedValues,
  shallowResolvedEqual,
  type TrackNode,
} from "./tracking";

/**
 * React hook to use JODS stores in components.
 *
 * Subscribes via `useSyncExternalStore` and tracks property reads on the
 * returned proxy so components only re-render when accessed paths change.
 * Compatible with React 16.8+ (with a useSyncExternalStore fallback) and
 * concurrent features / SSR via `getServerSnapshot`.
 *
 * @param store - The JODS store to subscribe to
 * @returns The current state of the store with computed properties automatically resolved when accessed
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
  const useSyncExternalStore = getUseSyncExternalStore();
  const useRef = getUseRef();
  const useCallback = getUseCallback();

  const storeRef = useRef(store);
  const snapshotRef = useRef<T>(store.getState());
  // Tracking from the most recently completed render — used by subscribe.
  const trackedRef = useRef<TrackNode>(createTrackNode());
  const hasReadsRef = useRef(false);

  // Store identity switched — reset cached snapshot / tracking.
  if (storeRef.current !== store) {
    storeRef.current = store;
    snapshotRef.current = store.getState();
    trackedRef.current = createTrackNode();
    hasReadsRef.current = false;
  }

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const applyIfChanged = (fromNotification: boolean): boolean => {
        const next = store.getState();
        const hasReads = hasReadsRef.current;
        const tracked = trackedRef.current;

        let changed: boolean;
        if (hasReads) {
          changed = hasTrackedChange(next, tracked, store);
        } else if (fromNotification) {
          // Zero-read fallback: any store notification is dirty.
          changed = true;
        } else {
          // Mount-time catch-up for mutations between render and subscribe.
          changed = !shallowResolvedEqual(snapshotRef.current, next, store);
        }

        if (changed) {
          snapshotRef.current = next;
          if (hasReads) {
            refreshTrackedValues(next, tracked, store);
          }
          return true;
        }
        return false;
      };

      // Catch mutations that landed after render's getSnapshot but before
      // this subscription was attached (useSyncExternalStore then re-reads
      // getSnapshot and schedules an update if identity changed).
      if (applyIfChanged(false)) {
        onStoreChange();
      }

      return store.subscribe(() => {
        if (applyIfChanged(true)) {
          onStoreChange();
        }
      });
    },
    [store]
  );

  // Must be referentially stable whenever the store contents (for this
  // subscriber) have not changed — React DEV warns / loops otherwise.
  const getSnapshot = useCallback(() => snapshotRef.current, [store]);

  const getServerSnapshot = useCallback(() => snapshotRef.current, [store]);

  const state = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );

  // Re-track on every render (StrictMode-safe). Previous render's node remains
  // readable until we replace it — subscribe already closed over the ref.
  const tracked = createTrackNode();
  trackedRef.current = tracked;
  hasReadsRef.current = false;

  const markRead = () => {
    hasReadsRef.current = true;
  };

  return createTrackingProxy(state, store, tracked, markRead);
}
