import { StoreState } from "../core/store";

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

/**
 * Applies a patch to an object, modifying it in-place.
 * Accepts plain nested updates and the marker objects produced by `diff()`.
 * @param target - Object to patch
 * @param changes - Changes to apply to the target
 * @returns The modified target object
 */
export function patch<T extends StoreState>(target: T, changes: Changes<T>): T {
  if (!changes || typeof changes !== "object") {
    return target;
  }

  let removedIndex = false;

  for (const key in changes) {
    if (!hasOwn.call(changes, key) || isUnsafeKey(key)) {
      continue;
    }

    const value = (changes as any)[key];

    // Handle deletions (null values)
    if (value === null && key in (target as any)) {
      delete (target as any)[key];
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
        delete (target as any)[key];
        removedIndex = true;
        continue;
      }

      // { __added } writes the new value
      if ("__added" in value) {
        (target as any)[key] = value.__added;
        continue;
      }

      // Handle diff format (__old/__new), including null/false/0/""
      if ("__new" in value) {
        (target as any)[key] = value.__new;
        continue;
      }

      const current = (target as any)[key];

      // Recurse into nested objects and arrays
      if (current && typeof current === "object") {
        patch(current, value);
        continue;
      }

      // Create a missing nested container so marker diffs still apply
      if (current == null) {
        const created = containerFor(value);
        (target as any)[key] = created;
        patch(created, value);
        continue;
      }
    }

    // Apply changes to the target
    if (value !== undefined) {
      // Only assign if value is not undefined
      (target as any)[key] = value;
    }
  }

  if (removedIndex && Array.isArray(target)) {
    shrinkArray(target);
  }

  return target;
}
