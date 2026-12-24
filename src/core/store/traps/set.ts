import { StoreState } from "../types";
import { holdReaders } from "../signal";
import { isComputed } from "../../computed-value";
import type { SubscriptionContext } from "../subscription";
import {
  announce,
  getRawValue,
  writeKey,
} from "./helpers";
import { checkStoreStateSerializable } from "../serializable";

export function setTrap<T extends StoreState>(
  sc: SubscriptionContext<T>, // sc: subscriptionContext
  target: T,
  prop: string | symbol,
  value: any,
  receiver: any
): boolean {
  const { ck } = sc;
  const key = String(prop);
  const raw = getRawValue(value);

  if (
    process.env.NODE_ENV !== "production" &&
    !isComputed(value)
  ) {
    checkStoreStateSerializable(raw, key, sc);
  }

  if (ck.has(key) && !isComputed(value)) {
    const def: any = Reflect.get(target, prop, receiver);
    if (typeof def?.set !== "function") return false;
    const record = sc.bq?.r; // bq: batchQueues; r: record
    if (record) record(key, raw);
    // A batch() of jods 4.5: its frame does not record here. u: undo
    else if (sc.bq?.u) def.set.call(receiver, raw);
    // The setter's own writes notify like any other.
    else announce(sc, key, new Set([() => def.set.call(receiver, raw)]));
    return true;
  }

  let changed = false;
  const held = holdReaders(() => {
    changed = writeKey(sc, target, key, raw);
  });

  if (changed) announce(sc, key, held);
  return true;
}
