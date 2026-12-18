import { StoreState } from "../types";
import { debug, DebugCategory } from "../../../utils/debug";
import { createSignal, getCurrentSubscriber } from "../signal";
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
  const currentSub = getCurrentSubscriber();

  if (key === "getState")
    return () => getState_impl(signals, ck, inst);

  if (key === "subscribe")
    return (subscriber: any, options: any) =>
      subscribe_impl(subscriber, sc, options);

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

  if (ck.has(key)) {
    const computedFnDefinition = Reflect.get(target, prop, receiver);
    if (isComputed(computedFnDefinition)) {
      // Track dependency on the computed key itself for the current subscriber
      if (currentSub !== null) {
        const actualSubscriber = cbMap.get(currentSub!);
        if (actualSubscriber) {
          const deps =
            sd.get(actualSubscriber) || new Set<string>();
          deps.add(key); // Add the computed property's key
          sd.set(actualSubscriber, deps);
          debug.log(
            "store" as DebugCategory,
            `Subscriber for ${key} (computed key) now tracking: YES`
          );
        }
      }

      // Call the computed function to get the actual value
      return (computedFnDefinition as ComputedValue<any, any>)(inst);
    } else {
      // This implies ck has a key for something not actually a computed function.
      return computedFnDefinition;
    }
  }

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
    // Track computed key dependency
    if (currentSub !== null) {
      const actualSubscriber = cbMap.get(currentSub!);
      if (actualSubscriber) {
        const deps =
            sd.get(actualSubscriber) || new Set<string>();
        deps.add(key); // Add the computed property's key
        sd.set(actualSubscriber, deps);
      }
    }

    // Call the computed function to get the actual value
    return (valueFromSignal as ComputedValue<any, any>)(inst);
  }

  const currentActiveSubscriberForDeps = getCurrentSubscriber();
  if (currentActiveSubscriberForDeps !== null) {
    const actualSubscriber = cbMap.get(
      currentActiveSubscriberForDeps
    );
    if (actualSubscriber) {
      const deps =
            sd.get(actualSubscriber) || new Set<string>();
      deps.add(key);
      sd.set(actualSubscriber, deps);
      debug.log(
        "store" as DebugCategory,
        `Subscriber for ${key} now tracking: YES (via proxy get signal)`
      );
    }
  }

  // When a top-level property (which might be an object/array) is read,
  // return it wrapped in makeReactive.
  // Pass the property key as the path so nested computed properties can be tracked correctly
  return context.makeReactive(valueFromSignal, () => {
    const sig = signals.get(key);
    if (sig) sig[1](shallowClone(sig[0]()));
  }, key);
}
