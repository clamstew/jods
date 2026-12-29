import { StoreState } from "../core/store";
import { bare, valueAt } from "../core/store/engine";
import { apart } from "../diff/apart";
import {
  copy,
  hasComputed,
  isComputedKey,
  isObj,
  isObject,
  isPlain,
  markerOf,
  patchTouchesComputed,
  syncSnapshot,
  type Memo,
} from "./computed";

/**
 * Type for changes that can include null values (to indicate deletion)
 * and the marker objects emitted by `diff()`.
 */
export type Changes<T extends StoreState> = {
  [K in keyof T]?:
    | T[K]
    | null
    | { __old?: T[K]; __new: T[K] }
    | { __added: T[K] }
    | { __removed: T[K] }
    | { __circular: true }
    | Changes<any>;
};

export function isUnsafeKey(key: string): boolean {
  return key === "__proto__" || key === "constructor" || key === "prototype";
}

function isIndexKey(key: string): boolean {
  return /^(0|[1-9]\d*)$/.test(key);
}

/** True when a change came from `diff()`: it has a marker, here or further down. */
function hasMarker(change: unknown): boolean {
  return (
    !!markerOf(change) ||
    (isObject(change) && Object.values(change).some(hasMarker))
  );
}

let errors: unknown[]; // where write() puts them, set by collect()

/** Runs `fn` and returns the errors of every write() in it. */
export function collect(fn: () => void): unknown[] {
  const outer = errors; // a subscriber can call patch() too
  const own: unknown[] = (errors = []);
  try {
    fn();
  } finally {
    errors = outer;
  }
  return own;
}

/** One step. A subscriber may throw, and what comes after still has to run. */
export function write(fn: () => void): void {
  try {
    fn();
  } catch (err) {
    errors.push(err);
  }
}

function shrinkArray(target: any[], removed: number[]): void {
  let len = target.length;
  while (len > 0 && !((len - 1) in target)) len--;
  if (len !== target.length) write(() => (target.length = len));
  // diff() removes items at the end only. When this list got longer meanwhile,
  // close the gap. A slot that was emptied on purpose stays.
  for (const i of removed.reverse())
    if (i < len && !(i in target)) write(() => target.splice(i, 1));
}

function mergeArray(incoming: any[], live: any[], memo: Memo): void {
  for (let i = 0; i < incoming.length; i++)
    writeMerged(live, String(i), incoming[i], memo);
  if (live.length > incoming.length)
    write(() => (live.length = incoming.length));
}

function mergeObject(
  live: Record<string, any>,
  incoming: Record<string, any>,
  memo: Memo
): void {
  for (const key of Object.keys(incoming))
    if (!isUnsafeKey(key) && !isComputedKey(live, key))
      writeMerged(live, key, incoming[key], memo);
  for (const key of Object.keys(live))
    if (!isComputedKey(live, key) && !Object.hasOwn(incoming, key))
      write(() => delete live[key]);
}

/** Sets `live[key]`. With `memo`, computed keys inside the old value stay. */
function writeMerged(live: any, key: string, next: any, memo: Memo | null): void {
  const current = memo && live[key];
  const list = Array.isArray(next);
  if (
    memo &&
    (list || isPlain(next)) &&
    isObj(current) &&
    Array.isArray(current) === list &&
    hasComputed(current, undefined, memo)
  ) {
    if (list) mergeArray(next, current as any[], memo);
    else mergeObject(current, next, memo);
  } else write(() => (live[key] = next));
}

function applyPatch(
  target: any,
  changes: any,
  memo: Memo | null,
  whole?: boolean
): any {
  const list = Array.isArray(target);
  let removed: number[] | undefined; // indexes to close up, for a list

  for (let key of Object.keys(changes)) {
    if (isUnsafeKey(key)) continue;
    const value = changes[key];
    if (list) {
      // diff() names items only. Setting `length` could empty or blow up a list
      if (!isIndexKey(key)) continue;
      // This list got shorter meanwhile: add at the end, not past it
      if (+key > target.length) key = String(target.length);
    }
    if (memo && isComputedKey(target, key)) continue;

    const marker = markerOf(value);
    // Circular placeholders from diff() leave the current value in place
    if (marker === "__circular") continue;

    // Deletions: null, { __removed }, and `{ __old, __new: undefined }`, which
    // JSON turns into `{ __old }`
    if (
      marker === "__removed" ||
      (marker === "__old" && Object.keys(value).length === 1) ||
      (value === null && key in target)
    ) {
      if (list) {
        removed ??= [];
        if (marker === "__removed") removed.push(+key);
      }
      if (key in target) write(() => delete target[key]);
    } else if (marker === "__added" || marker === "__new") {
      // The new value, including null/false/0/""
      writeMerged(target, key, value[marker], memo);
    } else if (isObject(value)) {
      const current = target[key];
      if (isObj(current)) applyPatch(current, value, memo);
      // A change inside something that is not here (it was deleted meanwhile)
      // is dropped: it would bring back only the part that changed. A plain
      // value is whole, so it is set.
      else if (whole || !hasMarker(value))
        writeMerged(
          target,
          key,
          isPlain(value) ? applyPatch({}, value, memo, true) : value,
          memo
        );
    } else if (value !== undefined) {
      writeMerged(target, key, value, memo);
    }
  }

  if (removed) shrinkArray(target, removed);

  return target;
}

/** Does an object get another id? Then another one was chosen there, or the list has another order. */
const isOther = (o: any, change: any): boolean =>
  isObj(o) &&
  isObject(change) &&
  (o.id !== (change.id?.__new ?? change.id ?? o.id) ||
    Object.keys(change).some((key) => isOther(valueAt(o, key), change[key])));

/**
 * Applies a patch to an object, modifying it in-place.
 * Accepts plain nested updates and the marker objects produced by `diff()`.
 * Read-only `computed()` keys are skipped so a patch cannot throw on them.
 * @param target - Object to patch
 * @param changes - Changes to apply to the target
 * @returns The modified target object
 */
export function patch<T extends StoreState>(target: T, changes: Changes<T>): T {
  // Arrays and other non-plain values are ignored, as null and undefined are.
  // An array would otherwise write numbered keys onto the store.
  if (!isPlain(changes)) return target;

  const failed = collect(() => {
    if (isOther(bare(target), changes))
      try {
        apart(target, () => applyPatch(copy(syncSnapshot(target)), changes, null), (changes = copy(changes)));
      } catch {
        // an object is inside of itself
      }
    applyPatch(target, changes, patchTouchesComputed(target, changes) ? new WeakMap() : null); // memo: computed flags, or null on the plain fast path
  });
  // As in the store: every change is applied, then the first error is thrown
  if (failed.length) throw failed[0];
  return target;
}
