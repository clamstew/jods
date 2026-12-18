import { StoreState } from "../types";
import {
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
} from "../subscription";
import { getState_impl } from "../state";
import { isBatchActive, recordBatchChange } from "../../batch";
import { queueSignalSubscribers } from "../signal";
import { ExtendedProxyContext } from "./helpers";
import { bumpStoreGen, STORE_QUIET } from "../store-meta";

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
    recordBatchChange(key, undefined);

    if (signals.has(key)) {
      const signal = signals.get(key)!;
      queueSignalSubscribers(signal[0] as any);
      signal[1](undefined);
      signals.delete(key);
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

    // Write undefined first so computed markDirty / `.__pc` run, then drop.
    if (signals.has(key)) {
      const signal = signals.get(key)!;
      signal[1](undefined);
      signals.delete(key);
    }
    ck.delete(key);

    try {
      Reflect.deleteProperty(target, prop);
    } catch {
      // Ignore errors deleting from raw target
    }

    bumpStoreGen(sc);

    if (!sc[STORE_QUIET]) {
      const currentState = getState_impl(
        signals,
        ck,
        inst
      );
      notifySubscribersForProxySet(
        sc,
        key,
        currentState,
        stateBeforeDelete
      );
      pb.value = { ...currentState };
    }
    return true;
  }

  try {
    return Reflect.deleteProperty(target, prop);
  } catch {
    return false;
  }
}
