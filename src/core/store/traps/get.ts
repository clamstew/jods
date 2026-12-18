import { StoreState } from "../types";
import { debug, DebugCategory } from "../../../utils/debug";
import { getCurrentSubscriber } from "../signal";
import { subscriberBag } from "../subscriber-bag";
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
import { Subscriber } from "../../../types";

function recordDep(
  cbMap: Map<() => void, Subscriber<any>>,
  sd: Map<Subscriber<any>, Set<string>>,
  key: string,
  signalSubs?: Set<() => void>
): void {
  const bag = subscriberBag;
  const one = getCurrentSubscriber();
  const n = bag ? bag.length : one ? 1 : 0;
  for (let i = 0; i < n; i++) {
    const cb = bag ? bag[i] : one!;
    const actual = cbMap.get(cb);
    if (actual) {
      let deps = sd.get(actual);
      if (!deps) sd.set(actual, (deps = new Set()));
      deps.add(key);
      continue;
    }
    // Foreign store tracker reading this store during retrack / bag paint.
    // Prefer `__fw` so mid-wave cascades bypass own-store __gen dedupe.
    if (signalSubs && (cb as any)._j) {
      const wrap = ((cb as any).__fw as (() => void) | undefined) || cb;
      signalSubs.add(wrap);
      const fx = ((cb as any)._fx ||
        ((cb as any)._fx = new Set())) as Set<Set<() => void>>;
      fx.add(signalSubs);
    }
  }
}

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
          cbs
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
      recordDep(cbMap, sd, key);
      debug.log(
        "store" as DebugCategory,
        `Subscriber for ${key} (computed key) now tracking: YES`
      );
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

  const signalSubs = (signal[0] as any).subscribers as
    | Set<() => void>
    | undefined;

  // Special handling for computed values stored in signals
  if (isComputed(valueFromSignal)) {
    recordDep(cbMap, sd, key, signalSubs);
    // Call the computed function to get the actual value
    return (valueFromSignal as ComputedValue<any, any>)(inst);
  }

  recordDep(cbMap, sd, key, signalSubs);
  // Truthy: tests may mock getCurrentSubscriber() as undefined.
  if (getCurrentSubscriber() || subscriberBag) {
    debug.log(
      "store" as DebugCategory,
      `Subscriber for ${key} now tracking: YES (via proxy get signal)`
    );
  }

  // When a top-level property (which might be an object/array) is read,
  // return it wrapped in makeReactive.
  // Pass the property key as the path so nested computed properties can be tracked correctly
  return context.makeReactive(valueFromSignal, () => {
    const sig = signals.get(key);
    if (sig) sig[1](shallowClone(sig[0]()));
  }, key);
}
