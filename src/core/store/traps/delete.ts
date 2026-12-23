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
  const done = Reflect.deleteProperty(target, prop);
  if (!signal || (signal[0] as any).__del) return done; // __del: tombstone

  ck.delete(key);
  const held = holdReaders(() => {
    const read = signal[0] as any;
    read.N = 1; // N: force write, the value may already be undefined
    signal[1](undefined);
    read.__del = 1; // __del: tombstone
    bumpKeys(sc.ks); // ks: keysSignal
  });
  announce(sc, key, isBatchingStore(sc), held);
  pruneIdleTombstones(signals, sc.sd, key); // sd: subscriberDeps
  return true;
}
