import { StoreState } from "../types";
import { createSignal } from "../signal";
import {
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
} from "../subscription";
import { getState_impl } from "../state";
import { isComputed } from "../../computed-value";
import { isBatchActive, recordBatchChange } from "../../batch";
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
  const { signals, ck, pb, inst, sc } = context;
  const key = String(prop);
  const raw = getRawValue(value);

  if (
    process.env.NODE_ENV !== "production" &&
    !isComputed(value) &&
    key !== "batch" &&
    key !== "beginBatch" &&
    key !== "commitBatch"
  ) {
    checkStoreStateSerializable(raw, key);
  }

  if (isBatchActive()) {
    if (ck.has(key)) {
      const def = Reflect.get(target, prop, _receiver);
      if (isComputed(def) && typeof (def as any).set === "function") {
        recordBatchChange(key, raw);
        return true;
      }
      return false;
    }
    recordBatchChange(key, raw);
    let signal = signals.get(key);
    let wrote = false;
    if (!signal) {
      bumpStoreGen(sc);
      signals.set(key, createSignal(raw));
      Reflect.set(target, prop, raw);
      wrote = true;
    } else {
      const wasDeleted = !!(signal[0] as any).__del;
      if (wasDeleted) {
        delete (signal[0] as any).__del;
        (signal[0] as any).N = 1;
      }
      if (wasDeleted || !Object.is(signal[0](), raw)) {
        bumpStoreGen(sc);
        signal[1](raw);
        Reflect.set(target, prop, raw);
        wrote = true;
      }
    }
    if (wrote) queueStoreTrackersForKey(sc, key);
    return true;
  }

  // Settable computed: full before/after snapshots (may touch many keys).
  if (ck.has(key)) {
    if (isComputed(value)) {
      Reflect.set(target, prop, value);
      registerComputedDefinition(inst, key, value);
      bumpStoreGen(sc);
      if (!sc[STORE_QUIET]) {
        const cur = getState_impl(signals, ck, inst);
        // notify advances pb (private base) before delivering to subscribers
        notifySubscribersForProxySet(sc, key, cur, pb.value);
      }
      return true;
    }
    const def = Reflect.get(target, prop, _receiver);
    if (isComputed(def) && typeof (def as any).set === "function") {
      const prev = getState_impl(signals, ck, inst);
      (def as any).set.call(inst, raw);
      if (!sc[STORE_QUIET]) {
        bumpStoreGen(sc);
        const cur = getState_impl(signals, ck, inst);
        notifySubscribersForProxySet(sc, key, cur, prev);
      }
      return true;
    }
    return false;
  }

  // Plain key (#88): no pre/post getState — notify COWs from pb.
  // Tombstone revive from main/#107.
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
      (signal[0] as any).N = 1;
    }
    if (wasDeleted || !Object.is(signal[0](), raw)) {
      signal[1](raw);
      Reflect.set(target, prop, raw);
      changed = true;
    } else {
      Reflect.set(target, prop, raw);
    }
  }

  if (isComputed(value)) {
    ck.add(key);
    Reflect.set(target, prop, value);
    registerComputedDefinition(inst, key, value);
    changed = true;
  }

  // Bump AFTER signal.write so markDirty runs first (#107).
  if (changed) {
    bumpStoreGen(sc);
    if (!sc[STORE_QUIET]) {
      if (ck.has(key)) {
        const cur = getState_impl(signals, ck, inst);
        notifySubscribersForProxySet(sc, key, cur, pb.value);
      } else {
        notifySubscribersForProxySet(sc, key);
      }
    }
  }
  return true;
}
