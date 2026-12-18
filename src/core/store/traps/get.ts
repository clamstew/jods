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


function addOwnDep(
  cbMap: Map<() => void, Subscriber<any>>,
  sd: Map<Subscriber<any>, Set<string>>,
  cb: () => void,
  key: string
): boolean {
  const actual = cbMap.get(cb);
  if (!actual) return false;
  (sd.get(actual) || sd.set(actual, new Set()).get(actual)!).add(key);
  return true;
}

function addForeignDep(cb: any, signalSubs?: Set<() => void>): void {
  if (!signalSubs || !cb._j) return;
  // Prefer `__fw` so mid-wave cascades bypass own-store __gen dedupe.
  signalSubs.add(cb.__fw || cb);
  (cb._fx || (cb._fx = new Set())).add(signalSubs);
}

function recordDep(
  cbMap: Map<() => void, Subscriber<any>>,
  sd: Map<Subscriber<any>, Set<string>>,
  key: string,
  signalSubs?: Set<() => void>
): void {
  const bag = subscriberBag;
  const one = getCurrentSubscriber();

  // Nested subscribe() during paint: prefer the live tracker over the bag.
  if (one) {
    if (addOwnDep(cbMap, sd, one, key)) return;
    if ((one as any)._j) {
      addForeignDep(one, signalSubs);
      return;
    }
    // Non-store subscriber (e.g. computed markDirty) — fall through to bag.
  }

  if (bag) {
    let anyOwn = 0;
    for (let i = 0; i < bag.length; i++)
      if (addOwnDep(cbMap, sd, bag[i], key)) anyOwn = 1;
    if (!anyOwn && bag.length && signalSubs) addForeignDep(bag[0], signalSubs);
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
    cbs,
    active,
    cbMap,
  } = sc;

  const key = String(prop);

  if (key === "getState")
    return () => {
      const c: any = getCurrentSubscriber();
      if (c) c.__g = 1;
      else
        subscriberBag?.forEach((t: any) => {
          const sub = cbMap.get(t);
          if (sub) globals.add(sub);
        });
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
    return () => JSON.parse(JSON.stringify(getState_impl(signals, ck, inst)));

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
