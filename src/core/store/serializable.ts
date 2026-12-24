import { isComputed } from "../computed-value";
import { debug } from "../../utils/debug";
import { getRawValue, isPlainObject } from "./traps/helpers";
import { getCurrentSubscriber, setCurrentSubscriber } from "./signal";
import { STORE_CTX } from "./store-meta";

/**
 * Development-only guards for non-JSON-serializable store values.
 *
 * Call sites must be wrapped in `process.env.NODE_ENV !== "production"` so
 * Vite's production `define` + minify dead-code-eliminate both the calls and
 * this module from published bundles. Warnings go through `debug.warn` so
 * `vite.strip-debug.js` also strips any leftover call sites.
 */

function warnNonSerializable(path: string, reason: string): void {
  debug.warn(
    "store",
    `Non-serializable value at "${path}": ${reason}. jods store state should be JSON-serializable (or a computed() value).`
  );
}

/** True when `value` is the store with the context `sc`, or holds it somewhere. */
function holds(value: any, sc: object, seen: Set<object>): boolean {
  if (value === null || typeof value !== "object") return false;
  // First: on a store, getRawValue() would read a key.
  const ctx = value[STORE_CTX];
  const raw = ctx ?? getRawValue(value);
  if (raw === sc) return true;
  if (seen.has(raw)) return false;
  seen.add(raw);
  if (ctx)
    return [...ctx.signals.values()].some((signal) =>
      holds(signal[0](), sc, seen)
    );
  if (!Array.isArray(raw) && !isPlainObject(raw)) return false;
  // Descriptors, so that no getter runs.
  return Object.values(Object.getOwnPropertyDescriptors(raw)).some((d: any) =>
    holds(d.value, sc, seen)
  );
}

function walk(
  value: unknown,
  path: string,
  visited: WeakSet<object>,
  sc?: object, // sc: context of the store that `value` goes into
  seen?: Set<object> // seen: what holds() has already looked at
): void {
  if (value === null) return;

  const valueType = typeof value;

  if (valueType === "string" || valueType === "boolean") return;

  if (valueType === "number") {
    if (!Number.isFinite(value as number)) {
      warnNonSerializable(path, `number is ${String(value)}`);
    }
    return;
  }

  if (valueType === "undefined") {
    warnNonSerializable(path, "undefined is not JSON-serializable");
    return;
  }

  if (valueType === "bigint") {
    warnNonSerializable(path, "BigInt is not JSON-serializable");
    return;
  }

  if (valueType === "symbol") {
    warnNonSerializable(path, "Symbol is not JSON-serializable");
    return;
  }

  if (valueType === "function") {
    if (isComputed(value)) return;
    warnNonSerializable(path, "functions are not JSON-serializable");
    return;
  }

  if (valueType !== "object") return;

  // A store in a store is fine, and it has checked its own state. Only a store
  // that ends up inside itself is a circle.
  if ((value as any)[STORE_CTX]) {
    if (sc && holds(value, sc, seen!))
      warnNonSerializable(path, "circular reference (the store is inside itself)");
    return;
  }

  // Unwrap nested jods proxies so we inspect the raw value
  const raw = getRawValue(value);
  if (raw !== value) {
    walk(raw, path, visited, sc, seen);
    return;
  }

  if (visited.has(value as object)) {
    warnNonSerializable(path, "circular reference");
    return;
  }
  visited.add(value as object);

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk(value[i], `${path}[${i}]`, visited, sc, seen);
    }
    return;
  }

  if (value instanceof Map) {
    warnNonSerializable(path, "Map is not JSON-serializable");
    return;
  }

  if (value instanceof Set) {
    warnNonSerializable(path, "Set is not JSON-serializable");
    return;
  }

  if (value instanceof Date) {
    warnNonSerializable(
      path,
      "Date is not JSON-serializable (use an ISO string)"
    );
    return;
  }

  if (!isPlainObject(value)) {
    const ctor = (value as object).constructor;
    const name = ctor?.name ? ctor.name : "object";
    warnNonSerializable(
      path,
      `class instance (${name}) is not JSON-serializable`
    );
    return;
  }

  for (const key of Reflect.ownKeys(value as object)) {
    if (typeof key === "symbol") {
      warnNonSerializable(
        `${path}[${String(key)}]`,
        "Symbol keys are not JSON-serializable"
      );
      continue;
    }

    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    // Getter-defined computed properties are intentionally supported
    if (descriptor?.get) continue;

    walk(
      (value as Record<string, unknown>)[key],
      path === "state" ? key : `${path}.${key}`,
      visited,
      sc,
      seen
    );
  }
}

/**
 * Warn about non-serializable values in store state (dev/test only).
 * No-op body in production after Vite `define` + DCE.
 */
export function checkStoreStateSerializable(
  value: unknown,
  path = "state",
  sc?: object
): void {
  if (process.env.NODE_ENV === "production") return;
  // Looking must not make the running reader depend on what is seen.
  const reader = getCurrentSubscriber();
  setCurrentSubscriber(null);
  try {
    walk(value, path, new WeakSet(), sc, new Set());
  } finally {
    setCurrentSubscriber(reader);
  }
}
