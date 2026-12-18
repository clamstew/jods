import { StoreState } from "../types";
import { notifySubscribersForProxySet } from "../subscription";
import { getState_impl } from "../state";
import { isBatchActive, recordBatchChange } from "../../batch";
import { queueSignalSubscribers } from "../signal";
import { ExtendedProxyContext } from "./helpers";
import { bumpStoreGen, STORE_QUIET, STORE_SNAP } from "../store-meta";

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

    signals.delete(key);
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
    return true;
  }

  try {
    return Reflect.deleteProperty(target, prop);
  } catch {
    return false;
  }
}
