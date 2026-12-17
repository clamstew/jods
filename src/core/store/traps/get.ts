import { StoreState } from "../types";
import {
  createSignal,
  getCurrentSubscriber,
  isComputedReadActive,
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
import { bumpStoreGen } from "../store-meta";

export function getTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol,
  receiver: any
): any {
  // Pass through symbol keys (STORE_CTX) without creating signals
  if (typeof prop === "symbol") {
    return Reflect.get(target, prop, receiver);
  }

  const { signals, ck, sd, pb, inst, sc } = context;

  if (!inst) {
    const key = String(prop);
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
  const key = String(prop);

  // #91: during computed recompute, plain deps read raw signals only.
  // Nested computed keys still take the ck path below.
  if (isComputedReadActive() && (ck.size === 0 || !ck.has(key))) {
    const signal = signals.get(key);
    if (signal) {
      const valueFromSignal = signal[0]();
      if (valueFromSignal === null || typeof valueFromSignal !== "object") {
        return valueFromSignal;
      }
      return context.makeReactive(valueFromSignal, () => {
        const sig = signals.get(key);
        if (sig) sig[1](shallowClone(sig[0]()));
      }, key);
    }
  }

  // #91: computed keys before API method checks / signal / makeReactive.
  if (ck.size > 0 && ck.has(key)) {
    const computedFnDefinition = (target as any)[key];
    if (isComputed(computedFnDefinition)) {
      const currentSub = getCurrentSubscriber();
      if (currentSub !== null) {
        const actualSubscriber = cbMap.get(currentSub);
        if (actualSubscriber) {
          const deps = sd.get(actualSubscriber) || new Set<string>();
          deps.add(key);
          sd.set(actualSubscriber, deps);
        }
      }
      return (computedFnDefinition as ComputedValue<any, any>)(inst);
    }
    return computedFnDefinition;
  }

  if (key === "getState")
    return () => getState_impl(signals, ck, inst);

  if (key === "subscribe")
    return (subscriber: any, options: any) =>
      subscribe_impl(subscriber, sc, options);

  // #88 follow-up: own-key setState with dep-aware bulk notify (no-op silent).
  if (key === "setState")
    return (patch: any) => {
      if (!patch || typeof patch !== "object") return null;
      const prev = pb.value;
      const changed = new Set<string>();
      for (const k of Object.keys(patch)) {
        if (ck.has(k)) continue;
        const v = patch[k];
        const sig = signals.get(k);
        if (!sig) {
          signals.set(k, createSignal(v));
          changed.add(k);
        } else if (!Object.is(sig[0](), v)) {
          sig[1](v);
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
    return () =>
      JSON.parse(
        JSON.stringify(
          getState_impl(signals, ck, inst)
        )
      );

  let signal = signals.get(key);
  if (!signal) {
    if (key in target) {
      if (
        typeof target[key as keyof T] === "function" &&
        !Object.prototype.hasOwnProperty.call(target, key)
      ) {
        // Likely a prototype method on the initial state object
        return target[key as keyof T];
      }
      // If not in signals, but in target, it's a non-reactive property
      return getRawValue(Reflect.get(target, prop, receiver));
    }
    return undefined;
  }

  const valueFromSignal = signal[0](); // This is a raw value

  // Special handling for computed values stored in signals
  if (isComputed(valueFromSignal)) {
    const currentSub = getCurrentSubscriber();
    if (currentSub !== null) {
      const actualSubscriber = cbMap.get(currentSub);
      if (actualSubscriber) {
        const deps = sd.get(actualSubscriber) || new Set<string>();
        deps.add(key);
        sd.set(actualSubscriber, deps);
      }
    }
    return (valueFromSignal as ComputedValue<any, any>)(inst);
  }

  const currentSub = getCurrentSubscriber();
  if (currentSub !== null) {
    const actualSubscriber = cbMap.get(currentSub);
    if (actualSubscriber) {
      const deps = sd.get(actualSubscriber) || new Set<string>();
      deps.add(key);
      sd.set(actualSubscriber, deps);
    }
  }

  // Primitives dominate computed dep reads — skip makeReactive (#91).
  if (valueFromSignal === null || typeof valueFromSignal !== "object") {
    return valueFromSignal;
  }

  // When a top-level property (which might be an object/array) is read,
  // return it wrapped in makeReactive.
  return context.makeReactive(valueFromSignal, () => {
    const sig = signals.get(key);
    if (sig) sig[1](shallowClone(sig[0]()));
  }, key);
}
