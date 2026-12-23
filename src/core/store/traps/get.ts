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
import { STORE_QUIET } from "../store-meta";

/** Record `key` as a dependency when `sub` tracks this store. */
function trackOwn(
  sc: ExtendedProxyContext<any>["sc"], // sc: subscriptionContext
  sub: any,
  key: string
): boolean {
  // k: subscriptionContext of a plain tracker; dp: its live dependency set.
  // Element bags track several stores, so they go through cbMap.
  let deps = sub.k === sc && sub.dp;
  if (!deps) {
    const subscriber = sc.cbMap.get(sub);
    if (!subscriber) return false;
    deps = sc.sd.get(subscriber);
    if (!deps) sc.sd.set(subscriber, (deps = new Set<string>()));
  }
  deps.add(key);
  sub.rec = 1; // rec: recorded own-store dependency
  return true;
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

  const { signals, ck, inst, sc } = context;

  const key = prop;
  const currentSub = getCurrentSubscriber();

  // #91: computed keys before API method checks / signal / makeReactive.
  if (ck.has(key)) {
    const def = (target as any)[key];
    if (isComputed(def)) {
      if (currentSub) trackOwn(sc, currentSub, key);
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
        if (sc.cbMap.get(c) === c) sc.globals.add(c);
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
        return setState_impl(partialState, sc, target);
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
    if (currentSub) trackOwn(sc, currentSub, key);
    return (valueFromSignal as ComputedValue<any, any>)(inst);
  }

  // #91: during computed recompute, skip proxy bookkeeping. markDirty still
  // registers via signal read; primitives skip makeReactive.
  if (currentSub && !(currentSub as any).__m) { // __m: markDirty brand
    if (trackOwn(sc, currentSub, key)) {
      debug.log(
        "store" as DebugCategory,
        `Subscriber for ${key} now tracking: YES (via proxy get signal)`
      );
    } else if ((currentSub as any)._j) { // _j: jods store tracker
      const sub = currentSub as any;
      const subs = (signal[0] as any).subscribers;
      subs.add(sub.__fw || sub); // __fw: foreign wrapper
      (sub._fx || (sub._fx = new Set())).add(subs); // _fx: foreign subscription sets
    }
  }

  return valueFromSignal === null || typeof valueFromSignal !== "object"
    ? valueFromSignal
    : context.seenProxy(valueFromSignal, key) ||
        context.makeReactive(valueFromSignal, () => {
        const sig = signals.get(key);
        if (sig) {
          (sig[0] as any).N = 1; // N: force write after revive
          sig[1](sig[0]());
        }
      }, key);
}
