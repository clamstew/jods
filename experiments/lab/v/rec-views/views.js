// Count, sum and a filtered, sorted list that follow the records of one list, and never look at the other rows.
import { patch } from "../rec-server/patch.js";
/** `where` picks rows, `sum` gives a number, `by` a sort key. `update(records, state)` after each change. */
export const derive = (key, { where = () => true, sum = () => 0, by = (r) => r.id }, state) => {
  let rows, v;
  const order = (a, b) => { const x = by(a), y = by(b); return x < y ? -1 : x > y ? 1 : String(a.id) < String(b.id) ? -1 : 1; };
  const place = (r) => { let lo = 0, hi = v.list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (v.list[m] !== r && order(v.list[m], r) < 0) lo = m + 1; else hi = m; } return lo; };
  const all = (s) => { const l = s[key] ?? []; rows = new Map(l.map((r) => [r.id, r])); const list = l.filter(where).sort(order); v = { list, count: list.length, sum: list.reduce((n, r) => n + sum(r), 0) }; };
  const swap = (old, now) => {
    if (old && where(old)) { v.count--; v.sum -= sum(old); v.list.splice(place(old), 1); }
    if (now && where(now)) { v.count++; v.sum += sum(now); v.list.splice(place(now), 0, now); }
  };
  all(state);
  return {
    get value() { return v; },
    update(recs, state) {
      for (const q of recs) {
        const [k, id, ...p] = q.p; if (k !== key) continue;
        if (id === undefined) return all(state); // a whole new list without ids
        const old = rows.get(id); if (!p.length && q.v === undefined && q.o === undefined) continue; // moved: not our order
        const now = p.length ? patch(old, [{ ...q, p }]) : q.v; swap(old, now);
        if (now) rows.set(id, now); else rows.delete(id);
      }
    },
  };
};
