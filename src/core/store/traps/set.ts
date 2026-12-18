import { StoreState } from "../types";
import { createSignal } from "../signal";
import {
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
  syncBatchPb,
} from "../subscription";
import { getState_impl } from "../state";
import { isComputed } from "../../computed-value";
import { isBatchingStore, recordBatchChange } from "../../batch";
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
  const key = typeof prop === "string" ? prop : String(prop);
  // Primitives dominate write benches — skip proxy unwrap.
  const raw =
    value !== null && typeof value === "object" ? getRawValue(value) : value;

  if (
    process.env.NODE_ENV !== "production" &&
    !isComputed(value) &&
    key !== "batch" &&
    key !== "beginBatch" &&
    key !== "commitBatch"
  ) {
    checkStoreStateSerializable(raw, key);
  }

  if (!isBatchingStore(sc)) syncBatchPb(sc);

  // Only quiet THIS store's writes when it opened the batch — cross-store
  // writes inside another store's batch notify normally (#90 review).
  if (isBatchingStore(sc)) {
    // Computed keys: replacing a computed applies live; settable writes defer.
    // Plain keys apply live — skip recordBatchChange + per-write STORE_GEN (#90).
    if (ck.has(key)) {
      if (isComputed(value)) {
        Reflect.set(target, prop, value);
        const sig = signals.get(key);
        if (sig) sig[1](value);
        else signals.set(key, createSignal(value));
        registerComputedDefinition(inst, key, value);
        return true;
      }
      const def = Reflect.get(target, prop, _receiver);
      if (isComputed(def) && typeof (def as any).set === "function") {
        recordBatchChange(key, raw);
        return true;
      }
      return false;
    }
    let signal = signals.get(key);
    let wrote = false;
    if (!signal) {
      signals.set(key, createSignal(raw));
      Reflect.set(target, prop, raw);
      wrote = true;
    } else {
      const wasDeleted = !!(signal[0] as any).__del;
      if (wasDeleted) {
        delete (signal[0] as any).__del;
        (signal[0] as any).N = 1;
      }
      // signal.write already Object.is-checks; revive must still write.
      if (wasDeleted) {
        signal[1](raw);
        Reflect.set(target, prop, raw);
        wrote = true;
      } else if ((signal[1] as (v: unknown) => boolean)(raw)) {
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
      const sig = signals.get(key);
      if (sig) sig[1](value);
      else signals.set(key, createSignal(value));
      registerComputedDefinition(inst, key, value);
      bumpStoreGen(sc);
      if (!sc[STORE_QUIET]) notifySubscribersForProxySet(sc, key);
      return true;
    }
    const def = Reflect.get(target, prop, _receiver);
    if (isComputed(def) && typeof (def as any).set === "function") {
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

  // Plain key (#88): no pre/post getState — notify COWs from pb.
  // Tombstone revive from main/#107.
  let signal = signals.get(key);
  let changed = false;
  if (!signal) {
    signal = createSignal(raw);
    signals.set(key, signal);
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
    if (!sc[STORE_QUIET]) notifySubscribersForProxySet(sc, key);
  }
  return true;
}
