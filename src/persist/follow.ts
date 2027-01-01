import { COMPUTED_SYMBOL } from "../core/computed-value";
import { bare, isPlain, NODE, raw, valueAt, wake } from "../core/store/engine";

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

/**
 * Another tab did what is in `turn`. So it goes into everything that an undo step here can bring back, or undo would take it back.
 * That is the copy of an object from before a step, and an object that a step has replaced: `rows = rows.filter(…)` puts a new list there.
 * What is in the store now has it already, also if it is in such a copy, or was at another place before.
 */
export const also = (step: any, turn: any, steps: any[]): void => {
  if (step !== steps[0]) return;
  const old = new Map<any, any>(), live = new Set(); // what can come back, and what is there now instead of it. live: all that is in the store
  const see = (o: any): void => {
    if (kind(o) && !live.has(o) && live.add(o)) for (const k in o) see(raw(valueAt(o, k)));
  };
  see(turn.root);
  const pair = (a: any, b: any): void => {
    if (a === b || !kind(a) || kind(a) !== kind(b) || old.has(a)) return;
    old.set(a, b);
    const rows = kind(a) > 1 && new Map(b.map((x: any) => [x?.id, x]));
    for (const k in a) {
      const x = raw(valueAt(a, k));
      pair(x, raw(rows ? x?.id && rows.get(x.id) : valueAt(b, k)));
    }
  };
  for (const one of steps) for (const [o, [, was]] of one) pair(was, o);
  for (const [o, [n, was]] of turn) for (let [a, b] of old) {
    for (let i = 9; i-- && !live.has(b) && old.has(b); ) b = old.get(b);
    if (b !== o || live.has(a)) continue;
    follow(a, was, o, true);
    wake(n.s.wrap(a)[NODE]);
  }
};

/**
 * Changes in `to` what is different between `was` and `now`. What is the same in both stays there as it is, so what was changed
 * there since stays too. Without `was`, a key that `now` does not have stays: it can be new in the code. Not in the rows of a list.
 * flat: only in `to` itself. What is inside may be in use somewhere else. keep: if both have changed the same, what `to` has stays.
 */
export const follow = (to: any, was: any, now: any, flat?: boolean, keep?: boolean): void => {
  if (kind(was) !== kind(now)) was = undefined;
  // A row is known by its id, and a text or a number, for example a tag, by itself
  const list = kind(now) > 1, lists = list ? [to, was || to, now] : [], rows = lists.map((l: any[]) => new Map(l.map((row) => [kind(row) ? row.id : row, row])));
  if (list && rows.every((m, i) => !m.has(undefined) && m.size === lists[i].length)) {
    // Each is there once, so the rows that are there stay, wherever they go
    const [here, had, is] = rows;
    is.forEach((row, id) => {
      if (!here.has(id) || text(had.get(id)) === text(row)) return;
      if (!flat && kind(row) && kind(row) === kind(here.get(id))) follow(here.get(id), had.get(id), row, false, keep);
      else if (!keep || text(here.get(id)) === text(had.get(id))) here.set(id, row); // it was a text, and is a row now, or the other way
    });
    const [mine, before, others] = rows.map((m) => [...m.keys()]);
    now = (keep ? both(others, before, mine) : both(mine, before, others)).map((id) => here.get(id) ?? is.get(id));
    now.forEach((row: any, i: number) => to[i] === row || (to[i] = row));
    was = undefined;
  } else if (keep && list && text(to) !== text(was)) return; // a list without ids is one value
  else {
    // In a list like this, each place counts. If some came or went on both sides, or the list is only that of the code, all of it is as it is now
    if (list && was?.length !== now.length && was?.length !== to.length) was = to;
    for (const k in { ...(list || was), ...now }) {
      const { value, get } = Object.getOwnPropertyDescriptor(bare(to), k) || {}, a = was?.[k], b = now[k];
      // A getter and a computed value are no data. And a place that is gone here stays so, or there would be a gap before it
      if (text(a) === text(b) || (list && was?.length === now.length && +k >= to.length) || get || value?.[COMPUTED_SYMBOL] || k === "__proto__") continue;
      // With another id it is another row. The one that is here can be in a list too, so it stays as it is
      if (!flat && kind(b) && kind(b) === kind(value) && b.id === value.id) follow(to[k], a, b, false, keep);
      else if (keep && text(value) !== text(a)) continue;
      else if (Object.hasOwn(now, k)) to[k] = b;
      else delete to[k];
    }
  }
  if (list && was?.length !== now.length) to.length = now.length;
};
