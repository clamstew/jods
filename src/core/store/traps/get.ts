import { StoreState } from "../types";
import { debug, DebugCategory } from "../../../utils/debug";
import { getCurrentSubscriber, cr } from "../signal";
import { getState_impl } from "../state";
import {
  isComputed,
  type ComputedValue,
} from "../../computed-value";
import { subscribe_impl } from "../subscription";
import { setState_impl } from "../state";
import { ExtendedProxyContext, getRawValue } from "./helpers";
import { bumpStoreGen } from "../store-meta";
import { flushPendingComputedSubscribers, createSignal } from "../signal";
import { registerComputedDefinition } from "../../computed-hooks";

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

  // Ensure inst is set
  if (!inst) {
    const key = String(prop);
    return key === "getState" ||
      key === "subscribe" ||
      key === "setState" ||
      key === "toJSON"
      ? () => undefined
      : Reflect.get(target, prop, receiver);
  }

  const { globals, cbs, active, cbMap } = sc;

  const key = String(prop);
  const currentSub = getCurrentSubscriber();
  const trackOwn = (sub: typeof currentSub) => {
    if (!sub) return false;
    const actualSubscriber = cbMap.get(sub);
    if (!actualSubscriber) return false;
    const deps = sd.get(actualSubscriber) || new Set<string>();
    deps.add(key);
    sd.set(actualSubscriber, deps);
    return true;
  };

  const wrap = (v: any) =>
    context.makeReactive(v, () => {
      const sig = signals.get(key);
      if (sig) {
        (sig[0] as any).N = 1;
        sig[1](sig[0]());
      }
    }, key);

  // #91: during computed recompute, plain deps read raw signals only.
  // Still invoke computed values (e.g. assigned via setState before ck catches up).
  if (cr.d && !ck.has(key)) {
    const signal = signals.get(key);
    if (signal && !(signal[0] as any).__del) {
      const v = signal[0]();
      if (isComputed(v)) {
        const currentSub = getCurrentSubscriber();
        if (currentSub) {
          const actualSubscriber = cbMap.get(currentSub);
          if (actualSubscriber) {
            const deps = sd.get(actualSubscriber) || new Set<string>();
            deps.add(key);
            sd.set(actualSubscriber, deps);
          }
        }
        return (v as ComputedValue<any, any>)(inst);
      }
      return v === null || typeof v !== "object" ? v : wrap(v);
    }
  }

  // #91: computed keys before API method checks / signal / makeReactive.
  if (ck.size > 0 && ck.has(key)) {
    const computedFnDefinition = (target as any)[key];
    if (isComputed(computedFnDefinition)) {
      trackOwn(currentSub);
      return (computedFnDefinition as ComputedValue<any, any>)(inst);
    }
    return computedFnDefinition;
  }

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
        if (partialState && typeof partialState === "object") {
          for (const k of Object.keys(partialState)) {
            const v = partialState[k];
            if (!isComputed(v)) continue;
            Reflect.set(target, k, v);
            const sig = signals.get(k);
            if (sig) sig[1](v);
            else signals.set(k, createSignal(v));
            ck.add(k);
            registerComputedDefinition(inst, k, v);
          }
        }
        const result = setState_impl(
          partialState, signals, ck, inst, pb, sd, globals, active, cbs
        );
        if (result) bumpStoreGen(sc);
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
    return () => JSON.parse(JSON.stringify(inst.getState()));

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
        return target[key as keyof T];
      }
      return getRawValue(Reflect.get(target, prop, receiver));
    }
    return undefined;
  }

  const valueFromSignal = signal[0]();

  if (isComputed(valueFromSignal)) {
    // Track computed key dependency
    trackOwn(currentSub);

    // Call the computed function to get the actual value
    return (valueFromSignal as ComputedValue<any, any>)(inst);
  }

  const currentActiveSubscriberForDeps = getCurrentSubscriber();
  // Truthy check: tests may mock getCurrentSubscriber() as undefined.
  if (currentActiveSubscriberForDeps) {
    if (trackOwn(currentActiveSubscriberForDeps)) {
      debug.log(
        "store" as DebugCategory,
        `Subscriber for ${key} now tracking: YES (via proxy get signal)`
      );
    } else if ((currentActiveSubscriberForDeps as any)._j) {
      const sub = currentActiveSubscriberForDeps as any;
      const subs = (signal[0] as any).subscribers as Set<() => void>;
      subs.add(sub.__fw || sub);
      ((sub._fx || (sub._fx = new Set())) as Set<Set<() => void>>).add(subs);
    }
  }

  // Primitives dominate computed dep reads — skip makeReactive (#91).
  if (valueFromSignal === null || typeof valueFromSignal !== "object") {
    return valueFromSignal;
  }

  return wrap(valueFromSignal);
}
