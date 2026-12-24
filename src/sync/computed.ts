import { json } from "../json";
import { isComputed } from "../core/computed-value";
import { STORE_CTX } from "../core/store/store-meta";
import type { StoreState } from "../core/store";

export type Memo = WeakMap<object, boolean>; // Memo: cached subtree computed flags

const raw = (value: any): any => (value?.__isProxy ? value.__raw : value); // __isProxy: nested proxy marker; __raw: raw nested value

export function isPlain(value: any): value is Record<string, any> {
  if (!isObject(value)) return false;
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
  const found = Object.values(target).some((v) => hasComputed(v, seen, memo));
  memo?.set(target, found);
  return found;
}

function treeHasComputed(target: any): boolean {
  const ctx = target?.[STORE_CTX]; // ctx: store subscription context
  if (ctx?.ck?.size) return true; // ck: definedComputedKeys
  if (ctx?.signals) {
    const seen = new WeakSet<object>();
    return [...ctx.signals.values()].some((s) => hasComputed(s[0](), seen));
  }
  return hasComputed(target);
}

export const isObj = (v: any): v is Record<string, any> =>
  !!v && typeof v === "object";

export const isObject = (v: unknown): v is Record<string, any> =>
  isObj(v) && !Array.isArray(v);

/** Names that `diff()` gives a meaning, in the order `patch()` checks them. */
export const MARKERS = [
  "__circular",
  "__removed",
  "__added",
  "__new",
  "__old",
];

/** The marker a change carries. Undefined for lists, values and nested changes. */
export const markerOf = (change: any): string | undefined =>
  isObject(change) ? MARKERS.find((m) => m in change) : undefined;

/** True when this patch can touch a live `computed()` key or computed subtree. */
export function patchTouchesComputed(target: any, changes: any): boolean {
  if (!isObj(target)) return false;
  for (const key in changes) {
    if (isComputedKey(target, key)) return true;
    const current = liveValue(target, key);
    const change = changes[key];
    if (
      isObj(change) &&
      isObj(current) &&
      (Array.isArray(change) || markerOf(change)
        ? hasComputed(current)
        : patchTouchesComputed(current, change))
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
  if (Array.isArray(value)) return value.map((item, i) => copy(item, liveValue(live, String(i))));
  if (!isPlain(value)) return value;
  const out: Record<string, any> = {};
  for (const key of Object.keys(value))
    if (key !== "__proto__" && !isComputedKey(live, key))
      // The value inside a marker belongs to the key the marker is on
      out[key] = copy(value[key], MARKERS.includes(key) ? live : liveValue(live, key));
  return out;
}

/** Snapshot used for sync diffs, with read-only `computed()` keys omitted. */
export function syncSnapshot<T extends StoreState>(store: T): T {
  const snap = json(store) as any;
  // json() returns the same object until something changes
  let out = snapshots.get(snap);
  if (!out)
    snapshots.set(snap, (out = treeHasComputed(store) ? copy(snap, store) : snap));
  return out;
}

const snapshots = new WeakMap<object, any>();

/** `of(key)` for every key of `from` where it is not undefined. Undefined when none is left. */
export function pick(from: any, of: (key: string) => any): any {
  const out: Record<string, any> = {};
  for (const key of Object.keys(from)) {
    const kept = of(key);
    if (kept !== undefined) out[key] = kept;
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * Changes as they are sent. JSON leaves out `undefined`, and a marker without
 * its value would arrive as `{}`. So this says what JSON says: no such key in an
 * object, `null` in a list. `next` is the snapshot that `changes` lead to.
 * Undefined when nothing is left.
 */
export const toWire = (changes: any, next: any): any =>
  pick(changes, (key) => {
    const change = changes[key];
    return markerOf(change)
      ? // On an object `{ __old, __new: undefined }` becomes `{ __old }`, a delete.
        // A copy: filters and mapToPatch may edit it, and snapshots are shared
        pick(change, (name) =>
          Array.isArray(next) && change[name] === undefined
            ? null
            : json(change[name])
        )
      : toWire(change, next[key]);
  });
