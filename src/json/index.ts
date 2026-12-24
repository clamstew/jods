// @ts-nocheck
/** A plain copy, with the values of computed keys. */
export function json(v, seen = new Map()) {
  if (typeof v !== "object" || !v) return v;
  if (v instanceof Date) return v.toJSON();
  if (seen.has(v)) return seen.get(v);
  const out = Array.isArray(v) ? [] : {};
  seen.set(v, out);
  for (const k of Array.isArray(v) ? v.keys() : Object.keys(v)) out[k] = json(typeof v[k] === "function" && v[k][Symbol.for("jods.cv")] ? v[k]() : v[k], seen);
  return out;
}
