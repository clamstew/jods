import {
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
  type SubscriptionContext,
} from "../subscription";
import { bumpStoreGen } from "../store-meta";
import { createSignal, getCurrentSubscriber } from "../signal";
import { isComputed } from "../../computed-value";
import { registerComputedDefinition } from "../../computed-hooks";
import type { Signal } from "../../../types";

// Helper function to get raw value from a potentially proxied value
export function getRawValue(value: any): any {
  return value?.__isProxy ? value.__raw : value; // __isProxy: nested proxy marker; __raw: raw nested value
}

export const isPlainObject = (value: unknown): value is Record<string, any> => {
  if (!value || typeof value !== "object") return false;
  const p = Object.getPrototypeOf(value); // p: prototype
  return p === Object.prototype || p === null;
};

export const arrayMutatorMethods =
  "push,pop,shift,unshift,splice,sort,reverse".split(",");

/** Record `key` as a dependency when `sub` tracks this store. */
export function trackOwn(
  sc: SubscriptionContext<any>, // sc: subscriptionContext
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

/** Read a signal for `sub`. Another store's tracker registers its wrapper. */
export function observe(signal: Signal<any>, sub: any): any {
  if (sub._j) { // _j: jods store tracker
    const subs = (signal[0] as any).subscribers;
    // sc, k: subscriptionContext; __fw: foreign wrapper
    subs.add(((signal[0] as any).sc !== sub.k && sub.__fw) || sub);
    (sub._fx || (sub._fx = new Set())).add(subs); // _fx: foreign subscription sets
  }
  return signal[0]();
}

/**
 * Depend on root `key`, whether or not it exists. A key that was never there
 * gets the tombstone a deleted key leaves, so adding it notifies.
 */
export function trackKey(sc: SubscriptionContext<any>, key: string): void { // sc: subscriptionContext
  const sub = getCurrentSubscriber();
  if (!sub || trackOwn(sc, sub, key)) return;
  let signal = sc.signals.get(key);
  if (!signal) {
    signal = createSignal<any>(undefined, sc);
    (signal[0] as any).__del = [key]; // __del: tombstone
    sc.signals.set(key, signal);
  }
  observe(signal, sub);
}

/** Depend on which keys the store has, not on their values. */
export function trackKeys(sc: SubscriptionContext<any>): void { // sc: subscriptionContext
  const sub = getCurrentSubscriber();
  if (sub) observe((sc.ks ||= createSignal<any>(0, sc)), sub); // ks: keysSignal
}

/**
 * The running reader depends on everything in this store: json() or getState().
 * A subscriber of another store then also follows all of its own one. 5.0 ends
 * that, but until then an app may count on it.
 */
export function trackAll(
  sc: SubscriptionContext<any>, // sc: subscriptionContext
  quiet?: unknown // 1 when jods reads for itself: no reason to call another store's reader
): void {
  const sub: any = getCurrentSubscriber();
  if (!sub) return;
  sub.__g = 1; // __g: global dependency flag
  if (sub.k === sc) return; // k: subscriptionContext
  if (!sub._j) trackKeys(sc); // a computed(). _j: jods store tracker
  else if (sc.cbMap.has(sub)) {
    // The bag of an element that declares this store: it maps to itself.
    sub.rec = 1; // rec: recorded own-store dependency
    sc.globals.add(sub);
  } else if (quiet !== 1 && !sub.so?.has(sc)) { // so: stores it subscribed to in this run
    // Another store's tracker. Every write of this store calls it.
    const readers = (sc.al ||= new Set()); // al: allReaders
    readers.add(sub.__fw || sub); // __fw: foreign wrapper
    (sub._fx ||= new Set()).add(readers); // _fx: foreign subscription sets
  }
}

/** Add those who read all of this store from another one to `held`, or to the batch. */
export function holdAll(
  sc: SubscriptionContext<any>, // sc: subscriptionContext
  held?: Set<() => void> // held: other readers, from holdReaders()
): Set<() => void> | undefined {
  if (sc.al?.size) { // al: allReaders
    const to = sc.bq?.p || (held ||= new Set()); // bq: batchQueues; p: readers and trackers
    sc.al.forEach((reader) => to.add(reader));
  }
  return held;
}

/** Tell readers of a key list that a key was added or removed. */
export function bumpKeys(keys?: Signal<any>): void {
  keys?.[1]({}); // never equal to the last value
}

/** Write root `key`, adding it if need be. True when anything changed. */
export function writeKey(
  sc: SubscriptionContext<any>, // sc: subscriptionContext
  target: any,
  key: string,
  raw: any
): boolean {
  const { signals } = sc;
  let signal = signals.get(key);
  target[key] = raw;
  if (isComputed(raw)) {
    sc.ck.add(key); // ck: definedComputedKeys
    registerComputedDefinition(sc.proxy, key, raw);
  }
  if (signal && !(signal[0] as any).__del) return signal[1](raw) as any; // __del: tombstone
  signal ||= createSignal<any>(undefined, sc);
  const read = signal[0] as any;
  read.__del = 0; // __del: tombstone
  // A key that comes back is listed last, as in a plain object
  signals.delete(key);
  signals.set(key, signal);
  signal[1](raw, 1);
  bumpKeys(sc.ks); // ks: keysSignal
  return true;
}

/** Drop deleted-key tombstones that no signal subscriber or `sd` entry holds. */
export function pruneIdleTombstones(
  { signals, sd }: Pick<SubscriptionContext<any>, "signals" | "sd">, // sd: subscriberDeps
  keys: Iterable<string> = signals.keys()
): void {
  for (const k of keys) {
    const read = signals.get(k)?.[0] as any;
    if (
      read?.__del && // __del: deleted tombstone
      !read.subscribers.size &&
      ![...sd.values()].some((deps) => deps.has(k))
    )
      signals.delete(k);
  }
}

/** Tell subscribers that root `key` changed: queued in a batch, else now. */
export function announce(
  sc: SubscriptionContext<any>, // sc: subscriptionContext
  key: string,
  held?: Set<() => void> // held: other readers, from holdReaders()
): void {
  held = holdAll(sc, held);
  // A batch also leaves STORE_GEN to its single flush (#90).
  // bq: batchQueues; u: undo, set while this store is batching.
  if (sc.bq?.u) return queueStoreTrackersForKey(sc, key);
  bumpStoreGen(sc);
  notifySubscribersForProxySet(sc, key, held);
}
