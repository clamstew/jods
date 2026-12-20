import { StoreState } from "../types";
import { debug, DebugCategory } from "../../../utils/debug";
import {
  getCurrentSubscriber,
  flushPendingComputedSubscribers,
} from "../signal";
import { getState_impl, setState_impl } from "../state";
import { isComputed, type ComputedValue } from "../../computed-value";
import { subscribe_impl } from "../subscription";
import { ExtendedProxyContext, getRawValue } from "./helpers";
import { bumpStoreGen, STORE_QUIET } from "../store-meta";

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
    return /^(getState|subscribe|setState|toJSON)$/.test(String(prop))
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
    (sub as any).rec = 1;
    return true;
  };

  // #91: computed / native-getter keys before API methods / signal / makeReactive.
  if (ck.has(key)) {
    const g = Object.getOwnPropertyDescriptor(target, key)?.get; // g: native getter
    if (g) {
      trackOwn(currentSub);
      return g.call(inst);
    }
    const def = (target as any)[key];
    if (isComputed(def)) {
      trackOwn(currentSub);
      return (def as ComputedValue<any, any>)(inst);
    }
    return def;
  }

  if (key === "getState")
    return () => {
      // Accessing getState during a subscriber run means the callback depends
      // on the whole snapshot — promote to global even if it also read a
      // computed (which alone would stay fine-grained / `__pc`-only).
      const c: any = getCurrentSubscriber(); // c: currentSubscriber
      if (c) {
        c.__g = c.rec = 1; // __g: global dependency flag; rec: recorded own-store dependency
        if (cbMap.get(c) === c) globals.add(c);
      }
      return getState_impl(signals, ck, inst);
    };

  if (key === "subscribe")
    return (subscriber: any, options: any) =>
      subscribe_impl(subscriber, sc, options);

  if (key === "setState")
    return (partialState: any) => {
      try {
        if (partialState) {
          const quiet = sc[STORE_QUIET];
          sc[STORE_QUIET] = true;
          try {
            for (const k in partialState)
              if (isComputed(partialState[k])) (inst as any)[k] = partialState[k];
          } finally {
            sc[STORE_QUIET] = quiet;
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
    if ((currentSub as any)?.__m) (currentSub as any).__miss = 1; // __m: markDirty brand; __miss: recompute saw missing key
    if (key in target) {
      const raw = (target as any)[key];
      if (typeof raw === "function" && !Object.hasOwn(target, key))
        return raw;
      return getRawValue(Reflect.get(target, prop, receiver));
    }
    return undefined;
  }

  const valueFromSignal = signal[0]();

  if (isComputed(valueFromSignal)) {
    // Track computed key dependency; invoke even during recompute (#91 review).
    trackOwn(currentSub);
    return (valueFromSignal as ComputedValue<any, any>)(inst);
  }

  // #91: during computed recompute, skip proxy bookkeeping. markDirty still
  // registers via signal read; primitives skip makeReactive.
  if (currentSub && !(currentSub as any).__m) {
    if (trackOwn(currentSub)) {
      debug.log(
        "store" as DebugCategory,
        `Subscriber for ${key} now tracking: YES (via proxy get signal)`
      );
    } else if ((currentSub as any)._j) {
      const sub = currentSub as any;
      const subs = (signal[0] as any).subscribers;
      subs.add(sub.__fw || sub);
      (sub._fx || (sub._fx = new Set())).add(subs);
    }
  }

  return valueFromSignal === null || typeof valueFromSignal !== "object"
    ? valueFromSignal
    : context.makeReactive(valueFromSignal, () => {
        const sig = signals.get(key);
        if (sig) {
          (sig[0] as any).N = 1; // N: force write after revive
          sig[1](sig[0]());
        }
      }, key);
}
