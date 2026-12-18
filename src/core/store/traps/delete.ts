import { StoreState } from "../types";
import { notifySubscribersForProxySet } from "../subscription";
import { getState_impl } from "../state";
import { isBatchActive, recordBatchChange } from "../../batch";
import { queuePendingSignalCallback } from "../signal";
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
      const subs = (signal[0] as any).subscribers as
        | Set<() => void>
        | undefined;
      // Match signal.write deferral: branded markDirty now so mid-batch
      // computed reads (incl. `"key" in store`) see the deletion; queue
      // store trackers for the outer flush.
      stashLostSubs(sc, key, signal[0] as any);
      signals.delete(key);
      if (subs && subs.size > 0) {
        for (const cb of subs) {
          if ((cb as any).__m) cb();
          else queuePendingSignalCallback(cb);
        }
      }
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
      bumpStoreGen(sc);
      // Drop the signal *before* markDirty so recomputes see `"key" in store`
      // as false (writing undefined first would leave `in` true and cache
      // undefined for `("a" in s) ? s.a : -1`). Stash listeners for re-add.
      let signalSubs: Set<() => void> | undefined;
      if (signal) {
        signalSubs = (signal[0] as any).subscribers as
          | Set<() => void>
          | undefined;
        stashLostSubs(sc, key, signal[0] as any);
        signals.delete(key);
      }
      ck.delete(key);

      try {
        Reflect.deleteProperty(target, prop);
      } catch {
        // Ignore errors deleting from raw target
      }

      // Dirty computeds after the key is gone; store trackers come from notify.
      if (!sc[STORE_QUIET] && signalSubs && signalSubs.size > 0) {
        for (const cb of [...signalSubs]) {
          if ((cb as any).__m) cb();
        }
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
