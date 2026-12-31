import { COMPUTED_SYMBOL } from "../core/computed-value";
import { bare, NODE, raw, valueAt, wake } from "../core/store/engine";

export const text = JSON.stringify;
/** 1: an object, 2: a list, 0: anything else */
const kind = (v: any) => (v && typeof v === "object" ? 1 + +Array.isArray(v) : 0);

/** The list `mine` with what was changed from `was` to `now`: what came, what went, and the new order if there is one. */
const both = (mine: any[], was: any[], now: any[]): any[] => {
  const [m, w, n] = [mine, was, now].map((list) => new Set(list));
  const old = was.filter((x) => n.has(x)), moved = now.filter((x) => w.has(x)).some((x, i) => x !== old[i]);
  const [first, other, has] = moved ? [now, mine, n] : [mine, now, m];
  // What one of the two took out is out. What only the other one has goes behind what it is behind there
  const out = first.filter((x) => !w.has(x) || (m.has(x) && n.has(x)));
  let at = 0;
  for (const x of other) {
    if (w.has(x) || has.has(x)) at = out.indexOf(x, at) + 1 || at;
    else out.splice(at++, 0, x);
  }
  return out;
};

/** Puts what `turn` changed in `o` into `to`, an older version of it. */
const put = (to: any, turn: any, o: any, was: any): void => {
  if (Array.isArray(o)) {
    const lists = [to, was, o].map((l) => l.map(raw)), ids = lists.every((l) => new Set(l.map((x: any) => x?.id ?? NODE)).size === l.length && !l.some((x: any) => x?.id == null));
    const [a, b, c] = lists.map((l) => l.map((x: any) => (ids ? x.id : x))), rows = new Map([...c.map((k: any, i: number) => [k, lists[2][i]]), ...a.map((k: any, i: number) => [k, lists[0][i]])] as any);
    to.splice(0, to.length, ...both(a, b, c).map((k) => rows.get(k)));
  } else for (const k of turn.differ(was, o)) {
    const now = Object.getOwnPropertyDescriptor(o, k);
    if (now) Object.defineProperty(to, k, now);
    else delete to[k];
  }
};
let old: Map<any, any>; // what a step can bring back, and what is there now instead of it
/**
 * Another tab did what is in `turn`. So it is in what was there before each undo step here too, or undo would take it back.
 * `rows = rows.filter(…)` puts a new list there, and undo brings the old one back. So that one gets it as well.
 */
export const also = (step: any, turn: any, steps: any[]): void => {
  const pair = (a: any, b: any): void => {
    if (a === b || !kind(a) || kind(a) !== kind(b) || old.has(a)) return;
    old.set(a, b);
    inside(a, b);
  };
  const inside = (a: any, b: any): void => {
    if (kind(a) > 1) {
      const rows = new Map(b.map((x: any) => [x?.id, x]));
      for (const x of a) if (x?.id !== undefined) pair(raw(x), raw(rows.get(x.id)));
    } else for (const k in a) pair(raw(valueAt(a, k)), raw(valueAt(b, k)));
  };
  const first = step === steps[0];
  if (first) {
    old = new Map();
    for (const one of steps) for (const [o, [, was]] of one) inside(was, o);
  }
  for (const [o, [n, was]] of turn) {
    const all = [o];
    for (const [a, b] of old) {
      let now = b;
      for (let i = 9; i-- && old.has(now); ) now = old.get(now);
      if (now === o) all.push(a);
    }
    for (const a of all) {
      if (first && a !== o) {
        put(a, turn, o, was);
        wake(n.s.wrap(a)[NODE]);
      }
      if (step.has(a)) put(step.get(a)[1], turn, o, was);
    }
  }
};

/**
 * Changes in `to` what is different between `was` and `now`. What is the same in both stays there as it is, so what was changed
 * there since stays too. Without `was`, a key that `now` does not have stays: it can be new in the code.
 */
export const follow = (to: any, was: any, now: any): void => {
  if (kind(was) !== kind(now)) was = undefined;
  // A row is known by its id, and a text or a number, for example a tag, by itself
  const list = kind(now) > 1, lists = list ? [to, was || to, now] : [], rows = lists.map((l: any[]) => new Map(l.map((row) => [kind(row) ? row.id : row, row])));
  if (list && rows.every((m, i) => !m.has(undefined) && m.size === lists[i].length)) {
    // Each is there once, so the rows that are there stay, wherever they go
    const [here, had, is] = rows;
    is.forEach((row, id) => {
      if (!here.has(id) || text(had.get(id)) === text(row)) return;
      if (kind(row) && kind(row) === kind(here.get(id))) follow(here.get(id), was && had.get(id), row);
      else here.set(id, row); // it was a text, and is a row now, or the other way
    });
    now = both([...here.keys()], [...had.keys()], [...is.keys()]).map((id) => here.get(id) ?? is.get(id));
    now.forEach((row: any, i: number) => to[i] === row || (to[i] = row));
    was = undefined;
  } else for (const k in { ...(list || was), ...now }) {
    const { value, get } = Object.getOwnPropertyDescriptor(bare(to), k) || {}, a = was?.[k], b = now[k];
    // A getter and a computed value are no data
    if (text(a) === text(b) || get || value?.[COMPUTED_SYMBOL] || k === "__proto__") continue;
    if (kind(b) && kind(b) === kind(value)) follow(to[k], a, b);
    else if (k in now) to[k] = b;
    else delete to[k];
  }
  if (list && was?.length !== now.length) to.length = now.length;
};
