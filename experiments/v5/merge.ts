import { isObject } from "./core.ts";

const byId = (list: any[]): Map<any, any> | undefined => {
  const map = new Map(list.map((row) => [isObject(row) ? row.id : undefined, row]));
  return map.size === list.length && !map.has(undefined) ? map : undefined;
};

/**
 * Apply to `mine` what changed from `base` to `theirs`. Where both changed the
 * same field, `mine` wins. Parts that did not change are the same objects.
 */
export function merge(base: any, mine: any, theirs: any): any {
  if (theirs === base || mine === theirs) return mine;
  if (mine === base) return theirs;
  if (!isObject(mine) || !isObject(theirs)) return mine;
  if (!Array.isArray(mine) && !Array.isArray(theirs)) {
    const old = isObject(base) ? base : {};
    const out: Record<string, any> = {};
    for (const key of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const value = merge(old[key], mine[key], theirs[key]);
      // A key one side removed and the other left alone is gone
      if (value !== undefined || (key in mine && key in theirs)) out[key] = value;
    }
    return out;
  }
  if (!Array.isArray(mine) || !Array.isArray(theirs)) return mine;
  const [b, m, t] = [Array.isArray(base) ? base : [], mine, theirs].map(byId);
  if (!b || !m || !t) return mine;
  const out: any[] = [];
  for (const [id, row] of m)
    if (t.has(id) || !b.has(id)) out.push(merge(b.get(id), row, t.get(id) ?? b.get(id)));
  // Rows that only they have go after the row they follow there
  theirs.forEach((row, i) => {
    if (m.has(row.id) || b.has(row.id)) return;
    const at = i ? out.findIndex((r) => r.id === theirs[i - 1].id) : -1;
    out.splice(i && at < 0 ? out.length : at + 1, 0, row);
  });
  return out;
}
