import { StoreState } from "../types";
import {
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
} from "../subscription";
import { getState_impl } from "../state";
import { isBatchActive, recordBatchChange } from "../../batch";
import { queueSignalSubscribers } from "../signal";
import { ExtendedProxyContext } from "./helpers";
import {
  bumpStoreGen,
  STORE_QUIET,
  STORE_SNAP,
  enterStoreWrite,
  exitStoreWrite,
  stashLostSubs,
} from "../store-meta";

// The deleteProperty trap implementation
export function deletePropertyTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol
): boolean {
  const {
    signals,
    ck,
    pb,
    inst,
    sc,
  } = context;

  const key = String(prop);

  // Check if we're in a batch operation
  if (isBatchActive()) {
    recordBatchChange(key, undefined, sc);

    if (signals.has(key)) {
      const signal = signals.get(key)!;
      // Keep the signal (tombstoned) so computed markDirty stays bound across
      // delete→re-add; ownKeys/has/getState skip `__del` entries.
      queueSignalSubscribers(signal[0] as any);
      signal[1](undefined);
      (signal[0] as any).__del = 1;
    }
    if (ck.has(key)) {
      ck.delete(key);
    }

    try {
      Reflect.deleteProperty(target, prop);
    } catch {
      // Ignore errors deleting from target during batch
    }

    bumpStoreGen(sc);
    // Own `._j` stay off signals; queue them for the outer batch flush
    // (peer-store top-level delete inside another store's batch).
    queueStoreTrackersForKey(sc, key);
    return true;
  }

  if (signals.has(key) || ck.has(key)) {
    const stateBeforeDelete = getState_impl(
      signals,
      ck,
      inst
    );

    const prevWrite = enterStoreWrite(sc);
    try {
      // Write undefined but keep the signal (tombstoned) so computed markDirty
      // stays bound and a later re-add notifies (not stuck on a stale cache).
      // Bump before the write so markDirty-delivered trackers share STORE_GEN
      // with notifySubscribersForProxySet (one notify for path + computed readers).
      if (signals.has(key)) {
        const signal = signals.get(key)!;
        bumpStoreGen(sc);
        if (!sc[STORE_QUIET]) {
          signal[1](undefined);
        }
        (signal[0] as any).__del = 1;
      }
      ck.delete(key);

      try {
        Reflect.deleteProperty(target, prop);
      } catch {
        // Ignore errors deleting from raw target
      }

      if (!sc[STORE_QUIET]) {
        const currentState = getState_impl(
          signals,
          ck,
          inst
        );
        try {
          notifySubscribersForProxySet(
            sc,
            key,
            currentState,
            stateBeforeDelete
          );
        } finally {
          bumpStoreGen(sc);
          sc[STORE_SNAP] = null;
        }
        pb.value = { ...currentState };
      }
    } finally {
      exitStoreWrite(prevWrite);
    }
    return true;
  }

  try {
    return Reflect.deleteProperty(target, prop);
  } catch {
    return false;
  }
}
