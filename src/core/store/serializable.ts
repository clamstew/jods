import { isComputed } from "../computed-value";
import { debug } from "../../utils/debug";
import { raw as getRawValue } from "./engine";
const isPlainObject = (v: object, p = Object.getPrototypeOf(v)) => !p || p === Object.prototype;

/**
 * Development-only guards for non-JSON-serializable store values.
 *
 * Call sites must be wrapped in `process.env.NODE_ENV !== "production"` so
 * Vite's production `define` + minify dead-code-eliminate both the calls and
 * this module from published bundles. Warnings go through `debug.warn` so
 * `vite.strip-debug.js` also strips any leftover call sites.
 */

/** Store API methods attached to the proxy — not user state. */
const STORE_API_KEYS = new Set([
  "getState",
  "subscribe",
  "setState",
  "toJSON",
]);

function warnNonSerializable(path: string, reason: string): void {
  debug.warn(
    "store",
    `Non-serializable value at "${path}": ${reason}. jods store state should be JSON-serializable (or a computed() value).`
  );
}

function walk(
  value: unknown,
  path: string,
  visited: WeakSet<object>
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

  // Unwrap nested jods proxies so we inspect the raw value
  const raw = getRawValue(value);
  if (raw !== value) {
    walk(raw, path, visited);
    return;
  }

  if (visited.has(value as object)) {
    warnNonSerializable(path, "circular reference");
    return;
  }
  visited.add(value as object);

  // Assigning a store into state creates a circular object graph
  if (
    typeof (value as { subscribe?: unknown }).subscribe === "function" &&
    typeof (value as { getState?: unknown }).getState === "function"
  ) {
    warnNonSerializable(path, "circular reference (store instance)");
    return;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      walk(value[i], `${path}[${i}]`, visited);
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

    // Skip store API methods if a store proxy is assigned into state
    if (STORE_API_KEYS.has(key)) continue;

    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    // Getter-defined computed properties are intentionally supported
    if (descriptor?.get) continue;

    walk(
      (value as Record<string, unknown>)[key],
      path === "state" ? key : `${path}.${key}`,
      visited
    );
  }
}

/**
 * Warn about non-serializable values in store state (dev/test only).
 * No-op body in production after Vite `define` + DCE.
 */
export function checkStoreStateSerializable(
  value: unknown,
  path = "state"
): void {
  if (process.env.NODE_ENV === "production") return;
  walk(value, path, new WeakSet());
}
