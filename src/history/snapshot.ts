import { isObj } from "../diff/walk";

/** What `JSON.parse(JSON.stringify(v))` gives for a value inside an object. */
function leaf(v: any): any {
  if (typeof v === "number") return Number.isFinite(v) ? v + 0 : null; // + 0: -0 becomes 0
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

// A Date is text in a snapshot, and a Map or Set is {}. Here is the value itself, by
// the snapshot of the object that has it, so that undo can put it back.
const own = new WeakMap<object, any>();
let special: any; // special: such a value, when the last call of snapshot() got one
/** A Date can be changed in place, so the store and the history each have their own. */
const take = (v: any): any => (v instanceof Date ? new Date(v) : v);

/** Turns `copy`, a copy of the snapshot `snap`, into the state it was made of. */
export function restore(snap: any, copy: any): any {
  for (const key of Object.keys(snap))
    if (isObj(snap[key])) restore(snap[key], copy[key]);
  const values = own.get(snap);
  for (const key in values) copy[key] = take(values[key]);
  return copy;
}

/**
 * Same result as `JSON.parse(JSON.stringify(v))`, but every part that equals
 * `old` (an earlier snapshot) is reused. Returns `old` itself when nothing
 * changed, so callers can compare with `===`, and history entries only cost
 * memory for what changed between them.
 */
export function snapshot(v: any, old?: any, depth = 0): any {
  if (typeof v === "bigint") JSON.stringify(v); // throws, as it always did
  if (!isObj(v)) return leaf(v);

  const arr = Array.isArray(v);
  const proto = arr || Object.getPrototypeOf(v);
  // Dates, class instances, toJSON() and very deep data go through JSON, which
  // also throws its usual error for cycles.
  if (
    depth > 200 ||
    typeof v.toJSON === "function" ||
    !(arr || proto === Object.prototype || proto === null)
  ) {
    if ([Date, Map, Set].some((type) => v instanceof type)) special = take(v);
    const text = JSON.stringify(v);
    return text === undefined ? undefined : snapshot(JSON.parse(text), old);
  }

  if (!isObj(old) || Array.isArray(old) !== arr) old = undefined;
  let out: any;
  let values: any; // values: the special ones in `v`

  if (arr) {
    if (old?.length !== v.length) out = [];
    for (let i = 0; i < v.length; i++) {
      const prev = old?.[i];
      const next = snapshot(v[i], prev, depth + 1) ?? null;
      if (special) (values ||= {})[i] = special;
      special = 0;
      if (!out && next !== prev) out = old.slice(0, i);
      if (out) out[i] = next;
    }
  } else {
    const keys = old ? Object.keys(old) : [];
    let n = 0; // n: keys kept so far
    if (!old) out = {};
    for (const key of Object.keys(v)) {
      const prev = old && Object.hasOwn(old, key) ? old[key] : undefined;
      const next = snapshot(v[key], prev, depth + 1);
      if (special) (values ||= {})[key] = special;
      special = 0;
      if (next === undefined) continue;
      if (!out && (keys[n] !== key || next !== prev)) out = firstKeys(old, keys, n);
      if (out) put(out, key, next);
      n++;
    }
    if (n < keys.length) out ||= firstKeys(old, keys, n);
  }
  out ||= old;
  if (values) own.set(out, values);
  return out;
}
