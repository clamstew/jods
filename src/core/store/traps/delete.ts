import { StoreState } from "../types";
import {
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
  syncBatchPb,
} from "../subscription";
import { isBatchActive, recordBatchChange } from "../../batch";
import { queueSignalSubscribers } from "../signal";
import { ExtendedProxyContext } from "./helpers";
import { bumpStoreGen, markStoreDirty, STORE_QUIET } from "../store-meta";

// The deleteProperty trap implementation
export function deletePropertyTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol
): boolean {
  const { signals, ck, sc } = context;

  const key = String(prop);

  if (!isBatchActive()) syncBatchPb(sc);

  // Check if we're in a batch operation
  if (isBatchActive()) {
    // Only settable-computed deletions need the changes Map; plain keys apply live.
    if (ck.size > 0 && ck.has(key)) {
      recordBatchChange(key, undefined);
    }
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
    markStoreDirty(sc);
    // Own `._j` stay off signals; queue them for the outer batch flush
    // (peer-store top-level delete inside another store's batch).
    queueStoreTrackersForKey(sc, key);
    return true;
  }

  if (signals.has(key) || ck.has(key)) {
    // Write undefined but keep the signal (tombstoned) so computed markDirty
    // stays bound and a later re-add notifies (not stuck on a stale cache).
    if (signals.has(key)) {
      const signal = signals.get(key)!;
      signal[1](undefined);
      (signal[0] as any).__del = 1;
    }
    ck.delete(key);

    try {
      Reflect.deleteProperty(target, prop);
    } catch {
      // Ignore errors deleting from raw target
    }

    bumpStoreGen(sc);

    // notify COWs from pb and drops tombstoned keys.
    if (!sc[STORE_QUIET]) notifySubscribersForProxySet(sc, key);
    return true;
  }

  try {
    return Reflect.deleteProperty(target, prop);
  } catch {
    return false;
  }
}
