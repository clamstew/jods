import { G, watch, changed, stop, type Watcher } from "../core/store/engine";

type RowFn = (item: any, i: number, list: readonly any[]) => any;
/** One row that is drawn alone. */
export interface Row extends Watcher {
  k: any; // k: the item
  i: number; // i: its place in the list
  v?: any; // v: the result it shows
  e?: number; // e: drawing it did not end: it throws
  d(): any; // d: draws it
}
type All = Map<RowFn, Map<any, Row[]>>;

/** The rows of one connection of an element. The element calls: begin, end of a drawing, late rows, stop. */
export class Rows {
  declare now: All; // now: function -> item -> its rows
  declare last: All;
  declare late: Set<Row>; // late: rows that heard of a change
  constructor() {
    this.now = new Map();
    this.last = new Map();
    this.late = new Set();
  }
  begin() {
    this.last = this.now;
    this.now = new Map();
  }
  each(all: All, fn: (row: Row) => void) {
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
  draw(el: any): any {
    let all: any; // el: the element has onrender(), which runs after a drawing of the element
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
}

/**
 * Makes a row function whose rows are drawn alone: `const line = row((todo) => html`<li>...`)`, outside of
 * `render()`, then `todos.map(line)`. A change in one row draws only that row.
 * The function may use its item, the index and what is in stores. Anything else would show old values.
 */
export function row<T, R>(fn: (item: T, index: number, list: T[]) => R): (item: T, index: number, list: readonly T[]) => R {
  // One parameter that is only the item, `(todo) => ...`: then the place in the list does not matter.
  const only = /^\(?[^,=.()]*\)?\s*=>/.test("" + fn);
  // It looks at the whole list: no row can be drawn alone.
  const all = fn.length > 2 || /^[^(]*\([^)]*\.\.\.|\barguments\b/.test("" + fn);
  return (item, i, list) => (all ? fn(item, i, list as T[]) : draw(fn as RowFn, only, item, i, list));
}
const draw = (fn: RowFn, only: boolean, item: any, i: number, list: readonly any[]): any => {
  const s = G.cur;
  if (!s?.d) return fn(item, i, list); // not in render() of an element
  // A row that changes is no reason to draw the element, also when it has `store`.
  if (!s.x && s.deep[0]) {
    s.deep = [];
    s.l = s.l.filter((_: any, i: number, l: any[]) => !l[i - (i % 3)].in);
  }
  const x: Rows = (s.x ||= new Rows()), last = x.last.get(fn);
  let now = x.now.get(fn);
  if (!now) x.now.set(fn, (now = new Map()));
  // The first drawing remembers nothing: many lists never change.
  if (!last) return fn(item, i, list);
  let r = last.get(item)?.find((r) => !r.n && (only || r.i === i));
  if (r) r.n = 1; // n: taken
  if (!r || s.all || r.e || r.c || changed(r)) {
    if (r) stop(r);
    const made: Row = (r = {
      on: 1, a: 1, l: [], k: item, i,
      f: () => (x.late.add(made), s.f()),
      d: () => ((made.e = 1), (made.v = watch(made, () => fn(item, i, list))), (made.e = 0), made.v),
    });
  }
  const rows = now.get(item);
  if (rows) rows.push(r);
  else now.set(item, [r]);
  if (!r.v || r.e)
    try {
      r.d();
    } catch {
      return fn(item, i, list); // it throws again, and now the element knows what it read
    }
  return r.v;
};
