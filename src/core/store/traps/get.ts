import { StoreState } from "../types";
import { debug, DebugCategory } from "../../../utils/debug";
import { getCurrentSubscriber } from "../signal";
import { getState_impl } from "../state";
import {
  isComputed,
  type ComputedValue,
} from "../../computed-value";
import { subscribe_impl } from "../subscription";
import { setState_impl } from "../state";
import { ExtendedProxyContext, getRawValue, shallowClone } from "./helpers";
import { bumpStoreGen } from "../store-meta";
import { flushPendingComputedSubscribers } from "../signal";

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

  const {
    signals,
    ck,
    sd,
    pb,
    inst,
    sc,
  } = context;

  // Ensure inst is set
  if (!inst) {
    // This check should only happen during initialization
    // For standard property access that's not one of our special methods
    // we return the value from the target directly
    const key = String(prop);
    if (
      key === "getState" ||
      key === "subscribe" ||
      key === "setState" ||
      key === "toJSON"
    ) {
      // These will be called once inst is properly set
      return () => undefined;
    }
    return Reflect.get(target, prop, receiver);
  }

  const {
    globals,
    busy,
    cbs,
    active,
    cbMap,
  } = sc;

  const key = String(prop);
  const currentSub = getCurrentSubscriber();

  if (key === "getState")
    return () => {
      // Accessing getState during a subscriber run means the callback depends
      // on the whole snapshot — promote to global even if it also read a
      // computed (which alone would stay fine-grained / `__pc`-only).
      const c: any = getCurrentSubscriber();
      if (c) c.__g = 1;
      return getState_impl(signals, ck, inst);
    };

  if (key === "subscribe")
    return (subscriber: any, options: any) =>
      subscribe_impl(subscriber, sc, options);

  if (key === "setState")
    return (partialState: any) => {
      try {
        const result = setState_impl(
          partialState,
          signals,
          ck,
          inst,
          pb,
          sd,
          globals,
          busy,
          active,
          cbs,
          sc
        );
        if (result) {
          bumpStoreGen(sc);
        }
        return result;
      } finally {
        // setState writes signals (markDirty may flag `.__pc`) but notifies via
        // its own sd/globals loop. Always flush — including when a subscriber
        // throws mid-notify — so pending computed trackers are not delivered on
        // a later unrelated write.
        flushPendingComputedSubscribers();
      }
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
    // Computed recompute reading a deleted/missing key — stay dirty so a
    // later re-add re-subscribes markDirty to the new signal.
    const missSub = getCurrentSubscriber();
    if (missSub && (missSub as any).__m) (missSub as any).__miss = 1;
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
  // Truthy check: tests may mock getCurrentSubscriber() as undefined.
  if (currentActiveSubscriberForDeps) {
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
    } else if ((currentActiveSubscriberForDeps as any)._j) {
      // Foreign store tracker (another store's subscribe retrack). Register the
      // `__fw` wrapper so mid-wave cascades bypass own-store __gen dedupe.
      const sub = currentActiveSubscriberForDeps as any;
      const wrap = (sub.__fw as (() => void) | undefined) || sub;
      const subs = (signal[0] as any).subscribers as Set<() => void>;
      subs.add(wrap);
      const fx = (sub._fx || (sub._fx = new Set())) as Set<Set<() => void>>;
      fx.add(subs);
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
