import { StoreState } from "../types";
import {
  getCurrentSubscriber,
  cr,
  beginSignalNotificationDeferral,
  resetSignalNotificationDeferral,
} from "../signal";
import { getState_impl } from "../state";
import {
  isComputed,
  type ComputedValue,
} from "../../computed-value";
import {
  subscribe_impl,
  notifyAfterBulkWrite,
} from "../subscription";
import { ExtendedProxyContext, getRawValue, shallowClone } from "./helpers";
import { bumpStoreGen, STORE_QUIET } from "../store-meta";

export function getTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol,
  receiver: any
): any {
  if (typeof prop === "symbol") {
    return Reflect.get(target, prop, receiver);
  }

  const { signals, ck, sd, pb, inst, sc } = context;
  const key = prop as string;

  if (!inst) {
    if (
      key === "getState" ||
      key === "subscribe" ||
      key === "setState" ||
      key === "toJSON"
    ) {
      return () => undefined;
    }
    return Reflect.get(target, prop, receiver);
  }

  const { cbMap } = sc;
  const track = () => {
    const sub = getCurrentSubscriber();
    if (sub === null) return;
    const actual = cbMap.get(sub);
    if (!actual) return;
    const deps = sd.get(actual) || new Set<string>();
    deps.add(key);
    sd.set(actual, deps);
  };
  const wrap = (v: any) =>
    context.makeReactive(v, () => {
      const sig = signals.get(key);
      if (sig) sig[1](shallowClone(sig[0]()));
    }, key);

  // #91: during computed recompute, plain deps read raw signals only.
  // Still invoke computed values (e.g. assigned via setState before ck catches up).
  if (cr.d && !ck.has(key)) {
    const signal = signals.get(key);
    if (signal) {
      const v = signal[0]();
      if (isComputed(v)) {
        track();
        return (v as ComputedValue<any, any>)(inst);
      }
      return v === null || typeof v !== "object" ? v : wrap(v);
    }
  }

  if (ck.has(key)) {
    const def = (target as any)[key];
    if (isComputed(def)) {
      track();
      return (def as ComputedValue<any, any>)(inst);
    }
    return def;
  }

  if (key === "getState") return () => getState_impl(signals, ck, inst);
  if (key === "subscribe")
    return (subscriber: any, options: any) =>
      subscribe_impl(subscriber, sc, options);

  if (key === "setState")
    return (patch: any) => {
      if (!patch || typeof patch !== "object") return null;
      const keys = Object.keys(patch);
      if (!keys.length) return null;

      // Pre-scan for no-op (own keys only; skip read-only computeds).
      const changed = new Set<string>();
      for (const k of keys) {
        const v = patch[k];
        if (isComputed(v)) {
          changed.add(k);
          continue;
        }
        if (ck.has(k)) continue;
        const raw = getRawValue(v);
        const sig = signals.get(k);
        if (!sig || !Object.is(sig[0](), raw)) changed.add(k);
      }
      if (!changed.size) return null;

      const prev = pb.value;
      const apply = () => {
        for (const k of keys) {
          const v = patch[k];
          if (isComputed(v)) {
            (inst as any)[k] = v;
            continue;
          }
          if (ck.has(k)) continue;
          (inst as any)[k] = getRawValue(v);
        }
      };

      // Prefer store.batch so N keys notify once. Unit-test proxies may lack
      // batch — fall back to the same quiet + signal-deferral pattern.
      const batchFn = (sc.proxy as any)?.batch ?? (inst as any)?.batch;
      if (typeof batchFn === "function") {
        batchFn.call(sc.proxy ?? inst, apply);
      } else {
        const prevQuiet = sc[STORE_QUIET];
        sc[STORE_QUIET] = true;
        beginSignalNotificationDeferral();
        try {
          apply();
        } finally {
          sc[STORE_QUIET] = prevQuiet;
          // Discard deferred signal callbacks — one store notify follows.
          resetSignalNotificationDeferral();
        }
        bumpStoreGen(sc);
        notifyAfterBulkWrite(sc, changed, prev);
      }

      return {
        changedKeys: changed,
        prevState: prev,
        currentState: pb.value,
      };
    };

  if (key === "toJSON")
    return () => JSON.parse(JSON.stringify(getState_impl(signals, ck, inst)));

  let signal = signals.get(key);
  if (!signal) {
    return key in target
      ? getRawValue(Reflect.get(target, prop, receiver))
      : undefined;
  }

  const valueFromSignal = signal[0]();

  if (isComputed(valueFromSignal)) {
    track();
    return (valueFromSignal as ComputedValue<any, any>)(inst);
  }

  track();
  return valueFromSignal === null || typeof valueFromSignal !== "object"
    ? valueFromSignal
    : wrap(valueFromSignal);
}
