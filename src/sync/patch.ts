import { StoreState } from "../core/store";
import {
  hasComputed,
  isComputedKey,
  isPlain,
  patchTouchesComputed,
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

const hasOwn = Object.prototype.hasOwnProperty; // hasOwn: hasOwnProperty

function isUnsafeKey(key: string): boolean {
  return key === "__proto__" || key === "constructor" || key === "prototype";
}

function isObject(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isIndexKey(key: string): boolean {
  return key !== "" && String(Number(key)) === key && Number(key) >= 0;
}

function containerFor(change: Record<string, any>): any[] | Record<string, any> {
  const keys = Object.keys(change);
  return keys.length > 0 && keys.every(isIndexKey) ? [] : {};
}

function shrinkArray(target: any[]): void {
  let len = target.length;
  while (len > 0 && !((len - 1) in target)) len--;
  if (len !== target.length) target.length = len;
}

function mergeArray(incoming: any[], live: any[], memo: Memo): void {
  const nextLen = incoming.length;
  const shared = Math.min(live.length, nextLen);
  for (let i = 0; i < shared; i++) {
    writeMerged(live, String(i), incoming[i], memo);
  }
  for (let i = shared; i < nextLen; i++) live[i] = incoming[i];
  if (live.length > nextLen) live.length = nextLen;
}

function mergeObject(
  live: Record<string, any>,
  incoming: Record<string, any>,
  memo: Memo
): void {
  for (const key in incoming) {
    if (!hasOwn.call(incoming, key) || isUnsafeKey(key)) continue;
    if (isComputedKey(live, key)) continue;
    writeMerged(live, key, incoming[key], memo);
  }
  for (const key of Object.keys(live)) {
    if (isComputedKey(live, key) || hasOwn.call(incoming, key)) continue;
    delete live[key];
  }
}

function writeMerged(live: any, key: string, next: any, memo: Memo): void {
  const current = live[key];
  if (
    isPlain(next) &&
    current &&
    typeof current === "object" &&
    !Array.isArray(current) &&
    hasComputed(current, new WeakSet(), memo)
  ) {
    mergeObject(current, next, memo);
    return;
  }
  if (
    Array.isArray(next) &&
    Array.isArray(current) &&
    hasComputed(current, new WeakSet(), memo)
  ) {
    mergeArray(next, current, memo);
    return;
  }
  live[key] = next;
}

function assignValue(target: any, key: string, value: any, memo: Memo | null) {
  if (memo) writeMerged(target, key, value, memo);
  else target[key] = value;
}

function applyPatch(target: any, changes: any, memo: Memo | null): any {
  let removedIndex = false;

  for (const key in changes) {
    if (!hasOwn.call(changes, key) || isUnsafeKey(key)) {
      continue;
    }
    if (memo && isComputedKey(target, key)) continue;

    const value = changes[key];

    // Handle deletions (null values)
    if (value === null && key in target) {
      delete target[key];
      if (Array.isArray(target)) removedIndex = true;
      continue;
    }

    if (isObject(value)) {
      // Circular placeholders from diff() leave the current value in place
      if (value.__circular === true) {
        continue;
      }

      // { __removed } deletes object keys and array indices
      if ("__removed" in value) {
        if (key in target) delete target[key];
        if (Array.isArray(target)) removedIndex = true;
        continue;
      }

      // JSON drops `__new: undefined` from `{ __old, __new: undefined }`
      if (
        "__old" in value &&
        !("__new" in value) &&
        Object.keys(value).length === 1
      ) {
        if (key in target) delete target[key];
        if (Array.isArray(target)) removedIndex = true;
        continue;
      }

      // { __added } writes the new value
      if ("__added" in value) {
        assignValue(target, key, value.__added, memo);
        continue;
      }

      // Handle diff format (__old/__new), including null/false/0/""
      if ("__new" in value) {
        assignValue(target, key, value.__new, memo);
        continue;
      }

      const current = target[key];

      // Recurse into nested objects and arrays
      if (current && typeof current === "object") {
        applyPatch(current, value, memo);
        continue;
      }

      // Create a missing nested container so marker diffs still apply
      if (current == null) {
        const created = containerFor(value);
        target[key] = created;
        applyPatch(created, value, memo);
        continue;
      }
    }

    // Apply changes to the target
    if (value !== undefined) {
      // Only assign if value is not undefined
      assignValue(target, key, value, memo);
    }
  }

  if (removedIndex && Array.isArray(target)) {
    shrinkArray(target);
  }

  return target;
}

/**
 * Applies a patch to an object, modifying it in-place.
 * Accepts plain nested updates and the marker objects produced by `diff()`.
 * Read-only `computed()` keys are skipped so a patch cannot throw on them.
 * @param target - Object to patch
 * @param changes - Changes to apply to the target
 * @returns The modified target object
 */
export function patch<T extends StoreState>(target: T, changes: Changes<T>): T {
  if (!changes || typeof changes !== "object") {
    return target;
  }

  const memo = patchTouchesComputed(target, changes) ? new WeakMap() : null; // memo: computed flags, or null on the plain fast path
  return applyPatch(target, changes, memo);
}
