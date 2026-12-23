import { StoreState, ProxyContext } from "../types";
import {
  notifySubscribersForProxySet,
  queueStoreTrackersForKey,
  type SubscriptionContext,
} from "../subscription";
import { bumpStoreGen } from "../store-meta";

// Extended context with shared state and functionality
export interface ExtendedProxyContext<T extends StoreState>
  extends ProxyContext<T> {
  sc: SubscriptionContext<T>; // sc: subscriptionContext
  seenProxy: (value: object, key: string) => any;
  makeReactive: (
    value: any,
    notifyParent?: () => void,
    currentPath?: string
  ) => any;
}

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

/** Drop deleted-key tombstones that no signal subscriber or `sd` entry holds. */
export function pruneIdleTombstones(
  signals: Map<string, { 0: () => any }>,
  sd: Map<any, Set<string>>, // sd: subscriberDeps
  key?: string
): void {
  const drop = (k: string) => {
    const signal = signals.get(k);
    if (!signal || !(signal[0] as any).__del) return; // __del: deleted tombstone
    if ((signal[0] as any).subscribers?.size) return;
    for (const deps of sd.values()) if (deps.has(k)) return;
    signals.delete(k);
  };
  if (key) drop(key);
  else for (const k of [...signals.keys()]) drop(k);
}

/** Tell subscribers that root `key` changed: queued in a batch, else now. */
export function announce(
  sc: SubscriptionContext<any>, // sc: subscriptionContext
  key: string,
  batching?: boolean
): void {
  // A batch also leaves STORE_GEN to its single flush (#90).
  if (batching) return queueStoreTrackersForKey(sc, key);
  bumpStoreGen(sc);
  notifySubscribersForProxySet(sc, key); // does nothing while quiet
}
