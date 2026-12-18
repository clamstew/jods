import { Store, StoreState } from "../../core/store";
import {
  getUseCallback,
  getUseRef,
  getUseSyncExternalStore,
} from "../../utils/reactUtils";
import {
  clearTrackNode,
  createTrackNode,
  createTrackingProxy,
  hasTrackedChange,
  refreshTrackedValues,
  shallowResolvedEqual,
  type TrackerRef,
  type TrackNode,
  type ViewCache,
} from "./tracking";

/**
 * React hook to use JODS stores in components.
 *
 * Subscribes via `useSyncExternalStore` and tracks property reads on the
 * returned proxy so components only re-render when accessed paths change.
 * Compatible with React 16.8+ (with a useSyncExternalStore fallback) and
 * concurrent features / SSR via `getServerSnapshot`.
 *
 * Reads always resolve against the live store, so event handlers and other
 * callbacks kept from an earlier render see current values even when a
 * notification was skipped as unrelated to render-tracked paths.
 *
 * Tracking uses two generations (prev + curr) so reads performed in
 * `useEffect` / `useLayoutEffect` survive the next render's track reset —
 * those effect reads are not re-collected until the following effect pass.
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
  // Two generations: subscribe consults both so effect-only reads from the
  // previous pass still invalidate after the next render clears `curr`.
  const currTrackedRef = useRef<TrackNode>(createTrackNode());
  const prevTrackedRef = useRef<TrackNode>(createTrackNode());
  const hasReadsRef = useRef(false);
  const viewCacheRef = useRef<ViewCache>(new WeakMap());

  const trackerRef = useRef({
    root: currTrackedRef.current,
    markRead: () => {
      hasReadsRef.current = true;
    },
    store,
  }) as TrackerRef;
  trackerRef.current.root = currTrackedRef.current;
  trackerRef.current.store = store;
  trackerRef.current.markRead = () => {
    hasReadsRef.current = true;
  };

  // Store identity switched — reset cached snapshot / tracking / views.
  if (storeRef.current !== store) {
    storeRef.current = store;
    snapshotRef.current = store.getState();
    clearTrackNode(currTrackedRef.current);
    clearTrackNode(prevTrackedRef.current);
    hasReadsRef.current = false;
    viewCacheRef.current = new WeakMap();
  }

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const applyIfChanged = (fromNotification: boolean): boolean => {
        const next = store.getState();
        const curr = currTrackedRef.current;
        const prev = prevTrackedRef.current;
        const hasReads =
          hasReadsRef.current ||
          curr.gets.size > 0 ||
          prev.gets.size > 0 ||
          !!curr.ownKeys ||
          !!prev.ownKeys ||
          (curr.has?.size ?? 0) > 0 ||
          (prev.has?.size ?? 0) > 0;

        let changed: boolean;
        if (hasReads) {
          changed =
            hasTrackedChange(next, curr, store) ||
            hasTrackedChange(next, prev, store);
        } else if (fromNotification) {
          // Zero-read fallback: any store notification is dirty.
          changed = true;
        } else {
          // Mount-time catch-up for mutations between render and subscribe.
          changed = !shallowResolvedEqual(snapshotRef.current, next, store);
        }

        // Always keep the cached snapshot current so anything still reading
        // it (and getSnapshot after a forced notify) is not stale. Re-renders
        // are gated solely by `changed` / onStoreChange.
        snapshotRef.current = next;
        if (hasReads) {
          refreshTrackedValues(next, curr, store);
          refreshTrackedValues(next, prev, store);
        }

        return changed;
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

  // Swap generations: last pass (render + effects) becomes `prev`, and a
  // fresh `curr` collects this pass. Effect-only deps remain visible via
  // `prev` until the following render swaps again.
  const swapped = prevTrackedRef.current;
  prevTrackedRef.current = currTrackedRef.current;
  currTrackedRef.current = swapped;
  clearTrackNode(currTrackedRef.current);
  hasReadsRef.current = false;
  trackerRef.current.root = currTrackedRef.current;

  return createTrackingProxy(
    state,
    store,
    trackerRef,
    viewCacheRef.current
  );
}
