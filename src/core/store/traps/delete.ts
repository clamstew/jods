import { StoreState } from "../types";
import { notifySubscribersForProxySet } from "../subscription";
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
      queueSignalSubscribers(signal[0] as any);
      stashLostSubs(sc, key, signal[0] as any);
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
    return true;
  }

  if (signals.has(key) || ck.has(key)) {
    const stateBeforeDelete = getState_impl(
      signals,
      ck,
      inst
    );

    const signal = signals.get(key);
    const prevWrite = enterStoreWrite(sc);
    try {
      // Bump before signal write so markDirty-delivered trackers share STORE_GEN
      // with notifySubscribersForProxySet (one notify for path + computed readers).
      bumpStoreGen(sc);
      // Write undefined before dropping the signal so computed markDirty runs
      // (computed-only subscribers are not globals and would otherwise miss delete).
      // Skip the write while quiet — batch uses queueSignalSubscribers instead.
      if (signal) {
        if (!sc[STORE_QUIET]) {
          signal[1](undefined);
        }
        // Keep markDirty listeners so a later re-add rebinds the same computeds.
        stashLostSubs(sc, key, signal[0] as any);
        signals.delete(key);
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
