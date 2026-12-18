import { StoreState } from "../types";
import { createSignal, getCurrentSubscriber, cr } from "../signal";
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
import { bumpStoreGen } from "../store-meta";
import { registerComputedDefinition } from "../../computed-hooks";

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
      const prev = pb.value;
      const changed = new Set<string>();
      for (const k of Object.keys(patch)) {
        const v = patch[k];
        if (isComputed(v)) {
          Reflect.set(target, k, v);
          const sig = signals.get(k);
          if (sig) sig[1](v);
          else signals.set(k, createSignal(v as any));
          ck.add(k);
          registerComputedDefinition(inst, k, v);
          changed.add(k);
          continue;
        }
        if (ck.has(k)) continue;
        const sig = signals.get(k);
        if (!sig) {
          signals.set(k, createSignal(v as any));
          Reflect.set(target, k, v);
          changed.add(k);
        } else if (!Object.is(sig[0](), v)) {
          sig[1](v);
          Reflect.set(target, k, v);
          changed.add(k);
        }
      }
      if (!changed.size) return null;
      bumpStoreGen(sc);
      return {
        changedKeys: changed,
        prevState: prev,
        currentState: notifyAfterBulkWrite(sc, changed, prev),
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
