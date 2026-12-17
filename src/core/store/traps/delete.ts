import { StoreState } from "../types";
import { notifySubscribersForProxySet } from "../subscription";
import { getState_impl } from "../state";
import { isBatchActive, recordBatchChange } from "../../batch";
import { queueSignalSubscribers } from "../signal";
import { ExtendedProxyContext } from "./helpers";
import { bumpStoreGen, markStoreDirty, STORE_QUIET } from "../store-meta";

export function deletePropertyTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol
): boolean {
  const { signals, ck, pb, inst, sc } = context;
  const key = String(prop);

  if (isBatchActive()) {
    // Only settable-computed deletions need the changes Map; plain keys apply live.
    if (ck.size > 0 && ck.has(key)) {
      recordBatchChange(key, undefined);
    }
    if (signals.has(key)) {
      queueSignalSubscribers(signals.get(key)![0] as any);
      signals.delete(key);
    }
    ck.delete(key);
    try {
      Reflect.deleteProperty(target, prop);
    } catch {
      /* ignore */
    }
    markStoreDirty(sc);
    return true;
  }

  if (signals.has(key) || ck.has(key)) {
    const prev = pb.value;
    signals.delete(key);
    ck.delete(key);
    try {
      Reflect.deleteProperty(target, prop);
    } catch {
      /* ignore */
    }
    bumpStoreGen(sc);
    if (!sc[STORE_QUIET]) {
      const cur = getState_impl(signals, ck, inst);
      // notify advances pb before delivering to subscribers
      notifySubscribersForProxySet(sc, key, cur, prev);
    }
    return true;
  }

  try {
    return Reflect.deleteProperty(target, prop);
  } catch {
    return false;
  }
}
