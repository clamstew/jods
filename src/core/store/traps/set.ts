import { StoreState } from "../types";
import { holdReaders } from "../signal";
import { notifySubscribersForProxySet } from "../subscription";
import { getState_impl } from "../state";
import { isComputed } from "../../computed-value";
import { isBatchingStore, recordBatchChange } from "../../batch-hook";
import {
  ExtendedProxyContext,
  announce,
  getRawValue,
  writeKey,
} from "./helpers";
import { registerComputedDefinition } from "../../computed-hooks";
import { checkStoreStateSerializable } from "../serializable";
import { STORE_QUIET, bumpStoreGen } from "../store-meta";

export function setTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol,
  value: any,
  _receiver: any
): boolean {
  const { signals, ck, inst, sc } = context;
  const key = String(prop);
  const raw = getRawValue(value);
  const batching = isBatchingStore(sc);

  if (
    process.env.NODE_ENV !== "production" &&
    !isComputed(value)
  ) {
    checkStoreStateSerializable(raw, key);
  }

  if (ck.has(key) && !isComputed(value)) {
    const def = Reflect.get(target, prop, _receiver);
    if (isComputed(def) && typeof (def as any).set === "function") {
      if (batching) {
        recordBatchChange(sc, key, raw);
        return true;
      }
      const prev = getState_impl(signals, ck, inst);
      (def as any).set.call(inst, raw);
      if (!sc[STORE_QUIET]) {
        bumpStoreGen(sc);
        notifySubscribersForProxySet(sc, key, prev);
      }
      return true;
    }
    return false;
  }

  let changed = false;
  const held = holdReaders(() => {
    changed = writeKey(sc, key, raw);
    (target as any)[prop] = raw;
    if (isComputed(value)) {
      ck.add(key);
      registerComputedDefinition(inst, key, value);
      changed = true;
    }
  });

  if (changed) announce(sc, key, batching, held);
  return true;
}
