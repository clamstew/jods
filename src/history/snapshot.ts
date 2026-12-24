/** fn: a snapshot met a function below the root, maybe a computed value. */
export const met = { fn: false };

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

/**
 * Same result as `JSON.parse(JSON.stringify(v))`, but every part that equals
 * `old` (an earlier snapshot) is reused. Returns `old` itself when nothing
 * changed, so callers can compare with `===`, and history entries only cost
 * memory for what changed between them.
 */
export function snapshot(v: any, old?: any, depth = 0): any {
  if (typeof v === "bigint") JSON.stringify(v); // throws, as it always did
  if (typeof v === "function" && depth > 1) met.fn = true;
  if (v === null || typeof v !== "object") return leaf(v);

  const arr = Array.isArray(v);
  const proto = arr || Object.getPrototypeOf(v);
  // Dates, class instances, toJSON() and very deep data go through JSON, which
  // also throws its usual error for cycles.
  if (
    depth > 200 ||
    typeof v.toJSON === "function" ||
    !(arr || proto === Object.prototype || proto === null)
  ) {
    const text = JSON.stringify(v);
    return text === undefined ? undefined : snapshot(JSON.parse(text), old);
  }

  if (!old || typeof old !== "object" || Array.isArray(old) !== arr)
    old = undefined;
  let out: any;

  if (arr) {
    if (old?.length !== v.length) out = [];
    for (let i = 0; i < v.length; i++) {
      const prev = old?.[i];
      const next = snapshot(v[i], prev, depth + 1) ?? null;
      if (!out && next !== prev) out = old.slice(0, i);
      if (out) out[i] = next;
    }
    return out || old;
  }

  const keys = old ? Object.keys(old) : [];
  let n = 0; // n: keys kept so far
  if (!old) out = {};
  for (const key of Object.keys(v)) {
    const prev = old && Object.prototype.hasOwnProperty.call(old, key) ? old[key] : undefined;
    const next = snapshot(v[key], prev, depth + 1);
    if (next === undefined) continue;
    if (!out && (keys[n] !== key || next !== prev)) out = firstKeys(old, keys, n);
    if (out) put(out, key, next);
    n++;
  }
  return out || (n < keys.length ? firstKeys(old, keys, n) : old);
}
