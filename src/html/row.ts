// @ts-nocheck
import { G, watch, changed, stop } from "../core/store/engine";

const hinted = new WeakSet();
const differ = (a, b) => {
  if (a?.strings) return a.strings !== b?.strings || a.values.some((v, i) => differ(v, b.values[i]));
  if (Array.isArray(a)) return !Array.isArray(b) || a.length !== b.length || a.some((v, i) => differ(v, b[i]));
  return typeof a !== typeof b || !(Object.is(a, b) || typeof a === "function" || (a && b && typeof a === "object"));
};

/** The rows of one connection of an element. The element calls: begin, end of a drawing, late rows, stop. */
class Rows {
  constructor(s) {
    this.s = s;
    this.now = new Map(); // function -> item -> its rows
    this.last = new Map();
    this.late = new Set(); // rows that heard of a change
  }
  begin() {
    this.last = this.now;
    this.now = new Map();
  }
  each(all, fn) {
    all.forEach((items) => items.forEach((rows) => rows.forEach(fn)));
  }
  end() {
    this.each(this.last, (row) => (row.n ? (row.n = 0) : stop(row)));
    this.last = new Map();
  }
  stop() {
    this.each(this.now, stop);
  }
  /** Draws the rows that changed. True: that is not enough, the element has to draw. */
  draw(el) {
    let all; // el: the element has onrender(), which runs after a drawing of the element
    for (const row of this.late)
      try {
        const old = row.v;
        if (!all && row.on && (row.c || changed(row))) all = el || !row.d()?._d?.(old);
      } catch {
        all = 1; // the full drawing reports the error, if it is still there
      }
    this.late.clear();
    return all;
  }
  /** Development: is the result still the same? */
  check(el) {
    for (const [fn, items] of this.now)
      this.each([items], (row) => {
        if (hinted.has(fn) || !row.on || row.e || changed(row)) return;
        const w = { on: 1, a: 1, l: [], f() {} };
        try {
          if (!differ(row.v, watch(w, () => fn(row.k, row.i)))) return;
          hinted.add(fn);
          console.warn(
            `[jods/html] <${el.localName}>: the function in row() ${fn.name || String(fn).slice(0, 60)} gives another result for the same data, so its rows can show old values. It uses something that is not in a store. Put that into a store, or take row() away.`
          );
        } catch {
          /* the next drawing reports it */
        } finally {
          stop(w);
        }
      });
  }
}

/**
 * Makes a row function whose rows are drawn alone: `const line = row((todo) => html`<li>...`)`, outside of
 * `render()`, then `todos.map(line)`. A change in one row draws only that row.
 * The function may use its item, the index and what is in stores. Anything else would show old values.
 */
export const row = (fn) => {
  // One parameter that is only the item, `(todo) => ...`: then the place in the list does not matter.
  const only = /^\(?[^,=.()]*\)?\s*=>/.test(fn);
  // It looks at the whole list: no row can be drawn alone.
  const all = fn.length > 2 || /^[^(]*\([^)]*\.\.\.|\barguments\b/.test(fn);
  return (item, i, list) => (all ? fn(item, i, list) : draw(fn, only, item, i, list));
};
const draw = (fn, only, item, i, list) => {
  const s = G.cur;
  if (!s?.d) return fn(item, i, list); // not in render() of an element
  // A row that changes is no reason to draw the element, also when it has `store`.
  if (!s.x && s.deep[0]) (s.deep = []), (s.l = s.l.filter((_, i, l) => !l[i - (i % 3)].in));
  const x = (s.x ||= new Rows(s)), last = x.last.get(fn);
  let now = x.now.get(fn);
  if (!now) x.now.set(fn, (now = new Map()));
  // The first drawing remembers nothing: many lists never change.
  if (!last) return fn(item, i, list);
  let r = last.get(item)?.find((r) => !r.n && (only || r.i === i));
  if (r) r.n = 1; // n: taken
  if (!r || s.all || r.e || r.c || changed(r)) {
    if (r) stop(r);
    r = { on: 1, a: 1, l: [], k: item, i, f: () => (x.late.add(r), s.f()), d: () => ((r.e = 1), (r.v = watch(r, () => fn(item, i, list))), (r.e = 0), r.v) }; // e: it threw
  }
  const rows = now.get(item);
  rows ? rows.push(r) : now.set(item, [r]);
  if (!r.v || r.e)
    try {
      r.d();
    } catch {
      return fn(item, i, list); // it throws again, and now the element knows what it read
    }
  return r.v;
};
