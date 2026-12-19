import { StoreState } from "../types";
import {
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
  syncBatchPb,
} from "../subscription";
import { isBatchingStore } from "../../batch";
import { queueSignalSubscribers } from "../signal";
import { ExtendedProxyContext } from "./helpers";
import { bumpStoreGen, STORE_QUIET } from "../store-meta";

export function deletePropertyTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol
): boolean {
  const { signals, ck, sc } = context;
  const key = String(prop);
  const batching = isBatchingStore(sc);

  if (!batching) syncBatchPb(sc);

  if (batching || signals.has(key) || ck.has(key)) {
    if (signals.has(key)) {
      const signal = signals.get(key)!;
      if (batching) queueSignalSubscribers(signal[0] as any);
      signal[1](undefined);
      (signal[0] as any).__del = 1;
    }
    ck.delete(key);

    try {
      Reflect.deleteProperty(target, prop);
    } catch {
      // Ignore errors deleting from raw target
    }

    if (batching) {
      queueStoreTrackersForKey(sc, key);
      return true;
    }

    bumpStoreGen(sc);
    if (!sc[STORE_QUIET]) notifySubscribersForProxySet(sc, key);
    return true;
  }

  try {
    return Reflect.deleteProperty(target, prop);
  } catch {
    return false;
  }
}
