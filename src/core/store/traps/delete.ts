import { StoreState } from "../types";
import {
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
} from "../subscription";
import { isBatchingStore } from "../../batch-hook";
import { queueSignalSubscribers } from "../signal";
import { ExtendedProxyContext } from "./helpers";
import { bumpStoreGen, STORE_QUIET } from "../store-meta";
import type { Signal } from "../../../types";

/** Drop a deleted-key signal when no computed markDirty still holds it. */
function dropIdleTombstone(
  signals: Map<string, Signal<any>>,
  key: string
): void {
  const signal = signals.get(key);
  if (!signal || !(signal[0] as any).__del) return; // __del: deleted tombstone
  const subs = (signal[0] as any).subscribers as Set<() => void> | undefined;
  if (subs) for (const cb of subs) if ((cb as any).__m) return; // __m: markDirty brand
  signals.delete(key);
}

export function deletePropertyTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol
): boolean {
  const { signals, ck, sc } = context;
  const key = String(prop);
  const batching = isBatchingStore(sc);

  if (batching || signals.has(key) || ck.has(key)) {
    if (signals.has(key)) {
      const signal = signals.get(key)!;
      if (batching) queueSignalSubscribers(signal[0] as any);
      signal[1](undefined);
      (signal[0] as any).__del = 1; // __del: deleted tombstone
    }
    ck.delete(key);

    try {
      Reflect.deleteProperty(target, prop);
    } catch {}

    if (batching) {
      queueStoreTrackersForKey(sc, key);
      dropIdleTombstone(signals, key);
      return true;
    }

    bumpStoreGen(sc);
    if (!sc[STORE_QUIET]) notifySubscribersForProxySet(sc, key);
    dropIdleTombstone(signals, key);
    return true;
  }

  try {
    return Reflect.deleteProperty(target, prop);
  } catch {
    return false;
  }
}
