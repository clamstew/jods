import { StoreState } from "../types";
import { createSignal } from "../signal";
import { notifySubscribersForProxySet } from "../subscription";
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
    if (!signal) {
      signals.set(key, createSignal(raw));
      Reflect.set(target, prop, raw);
      return true;
    }
    // signal.write already Object.is-checks; avoid a duplicate signal read.
    if ((signal[1] as (v: unknown) => boolean)(raw)) {
      Reflect.set(target, prop, raw);
    }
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
  // Bump STORE_GEN before signal.write so trackingCallback (seeded with __gen
  // at subscribe) fires once on the signal path and the store notify dedupes.
  let signal = signals.get(key);
  let changed = false;
  let writeSignal = false;
  if (!signal) {
    signal = createSignal(raw);
    signals.set(key, signal);
    Reflect.set(target, prop, raw);
    changed = true;
  } else if (!Object.is(signal[0](), raw)) {
    Reflect.set(target, prop, raw);
    changed = true;
    writeSignal = true;
  } else {
    Reflect.set(target, prop, raw);
  }

  if (isComputed(value)) {
    ck.add(key);
    Reflect.set(target, prop, value);
    registerComputedDefinition(inst, key, value);
    changed = true;
    writeSignal = false;
  }

  if (changed) {
    bumpStoreGen(sc);
    if (writeSignal) signal![1](raw);
    if (!sc[STORE_QUIET]) {
      // Newly-added computed needs a full snapshot; else lazy COW in notify.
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
