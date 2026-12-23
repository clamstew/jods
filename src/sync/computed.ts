import { json } from "../json";
import { isComputed } from "../core/computed-value";
import { STORE_CTX } from "../core/store/store-meta";
import type { StoreState } from "../core/store";

export type Memo = WeakMap<object, boolean>; // Memo: cached subtree computed flags

const raw = (value: any): any => (value?.__isProxy ? value.__raw : value); // __isProxy: nested proxy marker; __raw: raw nested value

export function isPlain(value: any): value is Record<string, any> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value); // proto: object prototype
  return proto === Object.prototype || proto === null;
}

export function isComputedKey(target: any, key: string): boolean {
  const ctx = target?.[STORE_CTX]; // ctx: store subscription context
  return ctx ? !!ctx.ck?.has?.(key) : isComputed(raw(target)?.[key]); // ck: definedComputedKeys
}

function liveValue(target: any, key: string): any {
  const signal = target?.[STORE_CTX]?.signals?.get?.(key); // STORE_CTX: store subscription context
  return signal ? signal[0]() : raw(target)?.[key];
}

export function hasComputed(
  value: any,
  seen: WeakSet<object> = new WeakSet(),
  memo?: Memo,
): boolean {
  if (isComputed(value)) return true;
  if (!value || typeof value !== "object") return false;
  const target = (value as any).__raw ?? value; // __raw: raw nested value
  if (seen.has(target)) return false;
  const cached = memo?.get(target);
  if (cached !== undefined) return cached;
  seen.add(target);
  let found = false;
  for (const key in target) {
    if (hasComputed(target[key], seen, memo)) {
      found = true;
      break;
    }
  }
  memo?.set(target, found);
  return found;
}

function treeHasComputed(target: any): boolean {
  const ctx = target?.[STORE_CTX]; // ctx: store subscription context
  if (ctx?.ck?.size) return true; // ck: definedComputedKeys
  if (ctx?.signals) {
    const seen = new WeakSet<object>();
    for (const signal of ctx.signals.values())
      if (hasComputed(signal[0](), seen)) return true;
    return false;
  }
  return hasComputed(target);
}

function isMarker(value: any): boolean {
  return (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    ("__new" in value ||
      "__added" in value ||
      "__removed" in value ||
      "__old" in value ||
      value.__circular === true)
  );
}

/** True when this patch can touch a live `computed()` key or computed subtree. */
export function patchTouchesComputed(target: any, changes: any): boolean {
  if (!target || typeof target !== "object" || !changes) return false;
  for (const key in changes) {
    if (isComputedKey(target, key)) return true;
    const current = liveValue(target, key);
    const change = changes[key];
    if (
      change &&
      typeof change === "object" &&
      !Array.isArray(change) &&
      !isMarker(change) &&
      current &&
      typeof current === "object"
    ) {
      if (patchTouchesComputed(current, change)) return true;
    } else if (
      current &&
      typeof current === "object" &&
      change &&
      typeof change === "object" &&
      hasComputed(current)
    )
      return true;
  }
  return false;
}

/**
 * Deep copy of plain data. With `live`, leaves out the keys that are
 * `computed()` there, as `patch()` does.
 */
export function copy(value: any, live?: any): any {
  if (Array.isArray(value)) return value.map((item) => copy(item));
  if (!isPlain(value)) return value;
  const out: Record<string, any> = {};
  for (const key of Object.keys(value))
    if (key !== "__proto__" && !isComputedKey(live, key))
      out[key] = copy(value[key], liveValue(live, key));
  return out;
}

function omitComputed(snapshot: any, source: any): any {
  if (Array.isArray(snapshot)) {
    const rawArr = Array.isArray(source) ? raw(source) : [];
    return snapshot.map((item: any, i: number) =>
      omitComputed(item, rawArr[i]),
    );
  }
  if (!isPlain(snapshot)) return snapshot;
  const out: Record<string, any> = {};
  const rawObj = source && typeof source === "object" ? raw(source) : source;
  for (const key of Object.keys(snapshot)) {
    if (rawObj && isComputed(rawObj[key])) continue;
    out[key] = omitComputed(snapshot[key], rawObj?.[key]);
  }
  return out;
}

/** Snapshot used for sync diffs, with read-only `computed()` keys omitted. */
export function syncSnapshot<T extends StoreState>(store: T): T {
  const snap = json(store);
  if (!treeHasComputed(store)) return snap;
  const ctx = (store as any)?.[STORE_CTX]; // ctx: store subscription context
  if (!ctx?.signals) return omitComputed(snap, store) as T;
  const out: Record<string, any> = {};
  for (const key of Object.keys(snap)) {
    if (ctx.ck?.has?.(key)) continue; // ck: definedComputedKeys
    const signal = ctx.signals.get(key);
    out[key] = omitComputed(
      snap[key],
      signal && !(signal[0] as any).__del ? signal[0]() : undefined, // __del: deleted tombstone
    );
  }
  return out as T;
}
