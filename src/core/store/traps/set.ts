import { StoreState } from "../types";
import { createSignal } from "../signal";
import { notifySubscribersForProxySet } from "../subscription";
import { getState_impl } from "../state";
import { isComputed } from "../../computed-value";
import { isBatchActive, recordBatchChange } from "../../batch";
import { ExtendedProxyContext, getRawValue } from "./helpers";
import { registerComputedDefinition } from "../../computed-hooks";
import { checkStoreStateSerializable } from "../serializable";
import { STORE_QUIET, bumpStoreGen, markStoreDirty } from "../store-meta";

export function setTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol,
  value: any,
  _receiver: any
): boolean {
  const { signals, ck, pb, inst, sc } = context;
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

  if (isBatchActive()) {
    // Computed keys: only settable computeds are deferred into the changes Map.
    // Plain keys apply live — skip recordBatchChange + per-write STORE_GEN (#90).
    if (ck.size > 0 && ck.has(key)) {
      const def = Reflect.get(target, prop, _receiver);
      if (isComputed(def) && typeof (def as any).set === "function") {
        recordBatchChange(key, raw);
        return true;
      }
      return false;
    }
    let signal = signals.get(key);
    if (!signal) {
      markStoreDirty(sc);
      signals.set(key, createSignal(raw));
      Reflect.set(target, prop, raw);
      return true;
    }
    // signal.write already Object.is-checks; avoid a duplicate signal read.
    if ((signal[1] as (v: unknown) => boolean)(raw)) {
      markStoreDirty(sc);
      Reflect.set(target, prop, raw);
    }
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
  let signal = signals.get(key);
  let changed = false;
  if (!signal) {
    signals.set(key, createSignal(raw));
    Reflect.set(target, prop, raw);
    changed = true;
  } else if (!Object.is(signal[0](), raw)) {
    signal[1](raw);
    Reflect.set(target, prop, raw);
    changed = true;
  } else {
    Reflect.set(target, prop, raw);
  }

  if (isComputed(value)) {
    ck.add(key);
    Reflect.set(target, prop, value);
    registerComputedDefinition(inst, key, value);
    changed = true;
  }

  if (changed) {
    bumpStoreGen(sc);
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
