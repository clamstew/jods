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
  // `key`, as in the set trap: a symbol is written under its text.
  const done = Reflect.deleteProperty(target, key);
  if (!done || !signal || read.__del) return done; // __del: tombstone

  ck.delete(key);
  const held = holdReaders(() => {
    signal[1](undefined, 1); // forced: the value may already be undefined
    read.__del = [key]; // __del: tombstone
    // Computeds are dirty now. Each lets go of this key when it runs again.
    read.subscribers.forEach((cb: any) => cb.tk?.add(read)); // tk: tombstones held
    bumpKeys(sc.ks); // ks: keysSignal
  });
  announce(sc, key, isBatchingStore(sc), held);
  // A subscriber may have added the key again by now.
  if (read.__del) pruneIdleTombstones(sc, read.__del); // __del: tombstone, [key]
  return true;
}
