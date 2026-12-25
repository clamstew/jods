import { isObj } from "../diff/walk";

/** fn: a snapshot met a function below the root, maybe a computed value. */
export const met = { fn: false };

/** What `JSON.parse(JSON.stringify(v))` gives for a value inside an object. */
function leaf(v: any): any {
  if (typeof v === "number") return Number.isFinite(v) ? v + 0 : null; // + 0: -0 becomes 0
  if (typeof v === "bigint") JSON.stringify(v); // throws, as it always did
  return typeof v === "string" || typeof v === "boolean" || v === null
    ? v
    : undefined;
}

/** Like `out[key] = value`, but `__proto__` becomes a plain key, as in JSON.parse. */
function put(out: any, key: string | number, value: any): void {
  if (key === "__proto__")
    Object.defineProperty(out, key, {
      value,
      configurable: true,
      enumerable: true,
      writable: true,
    });
  else out[key] = value;
}

function firstKeys(o: any, keys: string[], n: number): any {
  const out: any = {};
  for (let i = 0; i < n; i++) put(out, keys[i], o[keys[i]]);
  return out;
}

// What a snapshot cannot hold, by the snapshot of the object that has it, so that undo can
// put it back: a Map or Set, the time of a Date, or `true` for an object with one further in.
const own = new WeakMap<object, any>();
// special: what `own` keeps for one value. snapshot() finds that of `old` in it, and leaves
// that of `v`, or null. A second argument would make each write 1.6 times as slow.
let special: any;

/** Turns `copy`, a copy of the snapshot `snap`, into the state it was made of. */
export function restore(snap: any, copy: any): any {
  const values = own.get(snap);
  for (const key in values) {
    const value = values[key];
    copy[key] =
      value === true ? restore(snap[key], copy[key]) : isObj(value) ? value : new Date(value);
  }
  return copy;
}

/**
 * Same result as `JSON.parse(JSON.stringify(v))`, but every part that equals
 * `old` (an earlier snapshot) is reused. Returns `old` itself when nothing
 * changed, so callers can compare with `===`, and history entries only cost
 * memory for what changed between them.
 */
export function snapshot(v: any, old?: any, depth = 0): any {
  const had = !depth || special; // had: that of `old`
  special = null;
  if (!isObj(v)) {
    if (typeof v === "function") met.fn = true; // in a list, so below the root
    return leaf(v);
  }

  const arr = Array.isArray(v);
  const proto = arr || Object.getPrototypeOf(v);
  // Dates, class instances, toJSON() and very deep data go through JSON, which
  // also throws its usual error for cycles.
  if (
    depth > 200 ||
    typeof v.toJSON === "function" ||
    !(arr || proto === Object.prototype || proto === null)
  ) {
    const date = v instanceof Date;
    let out = old; // the same date has the same text, but a subclass may show its time zone
    if (proto !== Date.prototype || +v !== had) {
      const text = JSON.stringify(v);
      out = text && snapshot(JSON.parse(text), old);
    }
    if (date) special = +v;
    if (v instanceof Map || v instanceof Set) special = v;
    return out;
  }

  if (!isObj(old) || Array.isArray(old) !== arr) old = undefined;
  let out: any;
  let values: any; // values: what `own` keeps for `v`
  const was = had && own.get(old); // was: the same for `old`

  if (arr) {
    if (old?.length !== v.length) out = [];
    for (let i = 0; i < v.length; i++) {
      const prev = old?.[i];
      special = was?.[i];
      const next = snapshot(v[i], prev, depth + 1) ?? null;
      if (special !== null) (values ||= {})[i] = special;
      if (!out && next !== prev) out = old.slice(0, i);
      if (out) out[i] = next;
    }
  } else {
    const keys = old ? Object.keys(old) : [];
    let n = 0; // n: keys kept so far
    if (!old) out = {};
    for (const key of Object.keys(v)) {
      const prev = old && Object.hasOwn(old, key) ? old[key] : undefined;
      const item = v[key];
      if (depth && typeof item === "function") met.fn = true;
      let next = leaf(item);
      if (isObj(item)) { // a plain value has nothing in `own`, and most values are plain
        special = was?.[key];
        next = snapshot(item, prev, depth + 1);
        if (special !== null) (values ||= {})[key] = special;
      }
      if (next === undefined) continue;
      if (!out && (keys[n] !== key || next !== prev)) out = firstKeys(old, keys, n);
      if (out) put(out, key, next);
      n++;
    }
    if (n < keys.length) out ||= firstKeys(old, keys, n);
  }
  out ||= old;
  if (values) own.set(out, values);
  special = values ? true : null;
  return out;
}
