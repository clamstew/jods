import { StoreState } from "../types";
import { getCurrentSubscriber } from "../signal";
import { reads } from "../subscriber-bag";
import { getState_impl, setState_impl } from "../state";
import { isComputed, type ComputedValue } from "../../computed-value";
import { subscribe_impl } from "../subscription";
import {
  ExtendedProxyContext,
  getRawValue,
  observe,
  trackKey,
  trackKeys,
  trackOwn,
} from "./helpers";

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
      // The signal tells readers outside this store about a new definition.
      if (currentSub && !trackOwn(sc, currentSub, key)) {
        const signal = signals.get(key)!;
        (signal[0] as any).subscribers._c = 1; // _c: computed subscriber-set tag
        observe(signal, currentSub);
      }
      const value = (def as ComputedValue<any, any>)(inst);
      if (reads && !currentSub) reads.push(inst, key, value);
      return value;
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
        if (!c._j) trackKeys(sc); // _j: jods store tracker
      }
      return getState_impl(signals, ck, inst);
    };

  if (key === "subscribe")
    return (subscriber: any, options: any) =>
      subscribe_impl(subscriber, sc, options);

  if (key === "setState")
    return (partialState: any) => setState_impl(partialState, sc, target);

  if (key === "toJSON")
    return () => JSON.parse(JSON.stringify(inst.getState()));

  if (reads && !currentSub) reads.push(target, key, (target as any)[key]);
  const signal = signals.get(key);
  if (!signal)
    return key in target ? getRawValue((target as any)[key]) : trackKey(sc, key);

  const valueFromSignal = signal[0]();

  if (isComputed(valueFromSignal)) {
    // Track computed key dependency; invoke even during recompute (#91 review).
    if (currentSub) trackOwn(sc, currentSub, key);
    return (valueFromSignal as ComputedValue<any, any>)(inst);
  }

  // #91: during computed recompute, skip proxy bookkeeping. markDirty still
  // registers via signal read; primitives skip makeReactive.
  // __m: markDirty brand
  if (currentSub && !(currentSub as any).__m && !trackOwn(sc, currentSub, key))
    observe(signal, currentSub);

  return valueFromSignal === null || typeof valueFromSignal !== "object"
    ? valueFromSignal
    : context.seenProxy(valueFromSignal, key) ||
        context.makeReactive(valueFromSignal, () => {
        const sig = signals.get(key);
        if (sig) sig[1](sig[0](), 1);
      }, key);
}
