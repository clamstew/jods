import { StoreState } from "../types";
import { createSignal } from "../signal";
import { notifySubscribersForProxySet } from "../subscription";
import { getState_impl } from "../state";
import { isComputed } from "../../computed-value";
import { isBatchingStore, recordBatchChange } from "../../batch";
import { ExtendedProxyContext, getRawValue, shallowClone } from "./helpers";
import { registerComputedDefinition } from "../../computed-hooks";
import { checkStoreStateSerializable } from "../serializable";
import { STORE_QUIET, STORE_SNAP, bumpStoreGen } from "../store-meta";

function installComputed<T extends StoreState>(
  ctx: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol,
  key: string,
  value: any
) {
  const { signals, ck, inst } = ctx;
  ck.add(key);
  Reflect.set(target, prop, value);
  const sig = signals.get(key);
  if (sig) sig[1](value);
  else signals.set(key, createSignal(value));
  registerComputedDefinition(inst, key, value);
}

/** pb + STORE_SNAP before signal.write so in-subscriber writes/throws see current state. */
function waveNotify<T extends StoreState>(
  sc: ExtendedProxyContext<T>["sc"],
  key: string,
  cur: T,
  prev: T,
  mid?: () => void
) {
  sc.pb.value = cur;
  sc[STORE_SNAP] = { current: shallowClone(cur) as T, previous: prev };
  try {
    mid?.();
    notifySubscribersForProxySet(sc, key, cur, prev);
  } finally {
    sc[STORE_SNAP] = null;
  }
}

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

  if (isBatchingStore(sc)) {
    if (ck.has(key)) {
      if (isComputed(value)) {
        installComputed(context, target, prop, key, value);
        return true;
      }
      const def = Reflect.get(target, prop, _receiver);
      if (isComputed(def) && typeof (def as any).set === "function") {
        recordBatchChange(key, raw);
        return true;
      }
      return false;
    }
    if (isComputed(value)) {
      installComputed(context, target, prop, key, value);
      return true;
    }
    let signal = signals.get(key);
    if (!signal) {
      signals.set(key, createSignal(raw));
      Reflect.set(target, prop, raw);
      return true;
    }
    if ((signal[1] as (v: unknown) => boolean)(raw)) {
      Reflect.set(target, prop, raw);
    }
    return true;
  }

  if (ck.has(key)) {
    if (isComputed(value)) {
      installComputed(context, target, prop, key, value);
      bumpStoreGen(sc);
      if (!sc[STORE_QUIET]) {
        const prev = pb.value;
        waveNotify(sc, key, getState_impl(signals, ck, inst), prev);
      }
      return true;
    }
    const def = Reflect.get(target, prop, _receiver);
    if (isComputed(def) && typeof (def as any).set === "function") {
      const prev = getState_impl(signals, ck, inst);
      (def as any).set.call(inst, raw);
      if (!sc[STORE_QUIET]) {
        bumpStoreGen(sc);
        waveNotify(sc, key, getState_impl(signals, ck, inst), prev);
      }
      return true;
    }
    return false;
  }

  // Computed onto a plain key — store the function in the signal (main behavior).
  if (isComputed(value)) {
    const prev = pb.value;
    bumpStoreGen(sc);
    installComputed(context, target, prop, key, value);
    if (!sc[STORE_QUIET]) {
      waveNotify(sc, key, getState_impl(signals, ck, inst), prev);
    }
    return true;
  }

  // Plain key: bump + SNAP before signal.write (single notify via __gen dedupe).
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

  if (changed) {
    bumpStoreGen(sc);
    if (!sc[STORE_QUIET]) {
      const prev = pb.value;
      const cur = { ...(prev as object), [key]: raw } as T;
      if (ck.size > 0) {
        for (const k of ck) {
          if (!(k in (cur as object))) {
            const sig = signals.get(k);
            (cur as any)[k] = sig ? sig[0]() : (inst as any)[k];
          }
        }
      }
      waveNotify(sc, key, cur, prev, writeSignal ? () => signal![1](raw) : undefined);
    } else if (writeSignal) {
      signal![1](raw);
    }
  }
  return true;
}
