import { StoreState } from "../types";
import { isBatchingStore } from "../../batch-hook";
import { holdReaders } from "../signal";
import {
  ExtendedProxyContext,
  announce,
  bumpKeys,
  pruneIdleTombstones,
} from "./helpers";

export function deletePropertyTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol
): boolean {
  const { signals, ck, sc } = context;
  const key = String(prop);
  const signal = signals.get(key);
  const read = signal?.[0] as any;
  const done = Reflect.deleteProperty(target, prop);
  if (!signal || read.__del) return done; // __del: tombstone

  ck.delete(key);
  const held = holdReaders(() => {
    read.N = 1; // N: force write, the value may already be undefined
    signal[1](undefined);
    read.__del = 1; // __del: tombstone
    // Computeds are dirty now and subscribe again if they still read this key.
    // Left here, one that lists the store would keep every deleted key alive.
    const subs = read.subscribers;
    for (const cb of subs) if (cb.__m) subs.delete(cb); // __m: markDirty brand
    bumpKeys(sc.ks); // ks: keysSignal
  });
  announce(sc, key, isBatchingStore(sc), held);
  pruneIdleTombstones(signals, sc.sd, key); // sd: subscriberDeps
  return true;
}
