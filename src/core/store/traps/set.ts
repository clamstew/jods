import { StoreState } from "../types";
import { createSignal } from "../signal";
import {
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
} from "../subscription";
import { getState_impl } from "../state";
import { isComputed } from "../../computed-value";
import { isBatchingStore, recordBatchChange } from "../../batch-hook";
import { ExtendedProxyContext, getRawValue } from "./helpers";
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

  if (ck.has(key)) {
    if (isComputed(value)) {
      // Rebind: drop native accessor (if any) so computed() can be a data prop.
      Reflect.deleteProperty(target, prop);
      Reflect.set(target, prop, value);
      const sig = signals.get(key);
      if (sig) sig[1](value);
      else signals.set(key, createSignal(value));
      registerComputedDefinition(inst, key, value);
      if (!batching) {
        bumpStoreGen(sc);
        if (!sc[STORE_QUIET]) notifySubscribersForProxySet(sc, key);
      }
      return true;
    }
    const setter = Object.getOwnPropertyDescriptor(target, key)?.set; // setter: native setter
    if (setter) {
      if (batching) {
        setter.call(inst, raw);
        return true;
      }
      const prev = getState_impl(signals, ck, inst);
      setter.call(inst, raw);
      if (!sc[STORE_QUIET]) {
        bumpStoreGen(sc);
        notifySubscribersForProxySet(sc, key, undefined, prev);
      }
      return true;
    }
    const def = Reflect.get(target, prop, _receiver);
    if (isComputed(def) && typeof (def as any).set === "function") {
      if (batching) {
        recordBatchChange(key, raw);
        return true;
      }
      const prev = getState_impl(signals, ck, inst);
      (def as any).set.call(inst, raw);
      if (!sc[STORE_QUIET]) {
        bumpStoreGen(sc);
        notifySubscribersForProxySet(sc, key, undefined, prev);
      }
      return true;
    }
    return false;
  }

  let signal = signals.get(key);
  let changed = false;
  if (!signal) {
    signals.set(key, createSignal(raw));
    Reflect.set(target, prop, raw);
    changed = true;
  } else {
    const wasDeleted = !!(signal[0] as any).__del;
    if (wasDeleted) {
      delete (signal[0] as any).__del;
      (signal[0] as any).N = 1; // N: force write after revive
    }
    if (wasDeleted || (signal[1] as (v: unknown) => boolean)(raw)) {
      if (wasDeleted) signal[1](raw);
      changed = true;
    }
    Reflect.set(target, prop, raw);
  }

  if (isComputed(value)) {
    ck.add(key);
    Reflect.set(target, prop, value);
    registerComputedDefinition(inst, key, value);
    changed = true;
  }

  if (!changed) return true;
  if (batching) {
    queueStoreTrackersForKey(sc, key);
    return true;
  }
  bumpStoreGen(sc);
  if (!sc[STORE_QUIET]) notifySubscribersForProxySet(sc, key);
  return true;
}
