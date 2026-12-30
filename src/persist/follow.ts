import { COMPUTED_SYMBOL } from "../core/computed-value";
import { bare, isPlain } from "../core/store/engine";

export const text = JSON.stringify;
/** 1: an object, 2: a list, 0: anything else, for example a date */
export const kind = (v: any) => (v && typeof v === "object" && isPlain(v) ? 1 + +Array.isArray(v) : 0);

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

/** Another tab did what is in `turn`. So it is in what was there before each undo step here too, or undo would take it back. */
export const also = (step: any, turn: any): void => {
  for (const [o, [, was]] of turn) {
    const had = step.get(o);
    if (!had) continue;
    if (Array.isArray(o)) had[1] = both(had[1], was, o);
    else for (const k of turn.differ(was, o)) {
      const now = Object.getOwnPropertyDescriptor(o, k);
      if (now) Object.defineProperty(had[1], k, now);
      else delete had[1][k];
    }
  }
};

/**
 * Changes in `to` what is different between `was` and `now`. What is the same in both stays there as it is, so what was changed
 * there since stays too. Without `was`, a key that `now` does not have stays: it can be new in the code.
 * keep: if both have changed the same, what `to` has stays.
 */
export const follow = (to: any, was: any, now: any, keep?: boolean): void => {
  if (kind(was) !== kind(now)) was = undefined;
  // A row is known by its id, and a text or a number, for example a tag, by itself
  const list = kind(now) > 1, lists = list ? [to, was || to, now] : [], rows = lists.map((l: any[]) => new Map(l.map((row) => [kind(row) ? row.id : row, row])));
  if (list && rows.every((m, i) => !m.has(undefined) && m.size === lists[i].length)) {
    // Each is there once, so the rows that are there stay, wherever they go
    const [here, had, is] = rows;
    is.forEach((row, id) => here.has(id) && kind(row) && text(had.get(id)) !== text(row) && follow(here.get(id), was && had.get(id), row, keep));
    const [mine, before, others] = rows.map((m) => [...m.keys()]);
    now = (keep ? both(others, before, mine) : both(mine, before, others)).map((id) => here.get(id) ?? is.get(id));
    now.forEach((row: any, i: number) => to[i] === row || (to[i] = row));
    was = undefined;
  } else if (keep && list && text(to) !== text(was)) return; // a list without ids is one value
  else for (const k in { ...(list || was), ...now }) {
    const { value, get } = Object.getOwnPropertyDescriptor(bare(to), k) || {}, a = was?.[k], b = now[k];
    // A getter and a computed value are no data
    if (text(a) === text(b) || get || value?.[COMPUTED_SYMBOL] || k === "__proto__") continue;
    if (kind(b) && kind(b) === kind(value)) follow(to[k], a, b, keep);
    else if (keep && text(value) !== text(a)) continue;
    else if (k in now) to[k] = b;
    else delete to[k];
  }
  if (list && was?.length !== now.length) to.length = now.length;
};
