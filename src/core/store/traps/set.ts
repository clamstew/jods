import { StoreState } from "../types";
import { holdReaders } from "../signal";
import { isComputed } from "../../computed-value";
import {
  ExtendedProxyContext,
  announce,
  getRawValue,
  writeKey,
} from "./helpers";
import { checkStoreStateSerializable } from "../serializable";

export function setTrap<T extends StoreState>(
  context: ExtendedProxyContext<T>,
  target: T,
  prop: string | symbol,
  value: any,
  _receiver: any
): boolean {
  const { ck, inst, sc } = context;
  const key = String(prop);
  const raw = getRawValue(value);

  if (
    process.env.NODE_ENV !== "production" &&
    !isComputed(value)
  ) {
    checkStoreStateSerializable(raw, key);
  }

  if (ck.has(key) && !isComputed(value)) {
    const def: any = Reflect.get(target, prop, _receiver);
    if (typeof def?.set !== "function") return false;
    const record = sc.bq?.r; // bq: batchQueues; r: record, set while this store is batching
    if (record) record(key, raw);
    // The setter's own writes notify like any other.
    else announce(sc, key, new Set([() => def.set.call(inst, raw)]));
    return true;
  }

  let changed = false;
  const held = holdReaders(() => {
    changed = writeKey(sc, target, key, raw);
  });

  if (changed) announce(sc, key, held);
  return true;
}
