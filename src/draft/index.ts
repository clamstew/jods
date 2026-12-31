/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * A draft: a copy of a store whose changes wait for a yes. For what an AI agent proposes, for a form with Save and Cancel, for a preview.
 */
import { COMPUTED_SYMBOL } from "../core/computed-value";
import { bare, createStore, G, NODE, stateOf, subscribe, top, untracked } from "../core/store/engine";
import type { Store } from "../core/store/types";
import { also, follow, kind, text } from "../persist/follow";

/** One thing that is different in the draft. */
export interface Change {
  /** Where: `["tasks", "x7", "title"]`. A row of a list is there with its `id`, a text in a list with itself. */
  path: (string | number)[];
  /** "add" and "remove": a row or a key. "set": another value. "order": the rows of a list are in another order. */
  kind: "add" | "remove" | "set" | "order";
  /** What the store has there now, and what the draft has. `undefined`: it is not there. */
  was: any;
  is: any;
}
/** What is in the store, without the store: an answer is plain data. */
type Data<T> = T extends Store<infer D> ? D : T;

export interface Draft<T> {
  /** The copy. Change it like any other data. What is changed in the store shows here too, except where the draft has its own. */
  store: T;
  /** What is different from the store. Subscribers and `render()` can follow it. */
  readonly changes: Change[];
  /**
   * Takes over what an agent has changed. asked: the data that it got, as `json(plan.store)`. answer: all of it back, as `JSON.parse()`
   * gives it. An agent needs some seconds. What somebody else has changed since then stays.
   */
  propose(answer: Data<T>, asked?: Data<T>): void;
  /** Puts one change into the store, or all of them. */
  accept(change?: Change): void;
  /** Takes one change out of the draft, or all of them. */
  reject(change?: Change): void;
  /** From now on the draft does not follow the store. */
  end(): void;
}

/** The rows of a list by their id, if each has one of its own */
const rowsOf = (list: any): Map<any, any> | undefined => {
  const rows = new Map<any, any>(kind(list) > 1 ? list.map((row: any) => [kind(row) ? row.id : row, row]) : [[undefined, 0]]);
  return rows.has(undefined) || rows.size !== list.length ? undefined : rows;
};
/** The data alone. all: with its functions and getters too. What computed() made reads the store that it was written for */
const clone = (v: any, all?: boolean): any => {
  if (kind(v) !== 1) return kind(v) ? bare(v).map((row: any) => clone(row, all)) : v;
  const o = bare(v), out: any = {};
  for (const k of Object.keys(o)) {
    const own = Object.getOwnPropertyDescriptor(o, k)!, { get, value } = own;
    if (get) {
      if (all) Object.defineProperty(out, k, own);
    } else if (!value?.[COMPUTED_SYMBOL] || (all && "set" in value)) out[k] = clone(value, all);
  }
  return out;
};

/** What is different in `b` */
const diff = (a: any, b: any, path: any[] = [], out: Change[] = []): Change[] => {
  const say = (kind: Change["kind"], was: any, is: any, at = path) => out.push({ path: at, kind, was, is });
  const [x, y] = [rowsOf(a), rowsOf(b)];
  if (x && y) {
    x.forEach((row, id) => (y.has(id) ? diff(row, y.get(id), [...path, id], out) : say("remove", row, undefined, [...path, id])));
    y.forEach((row, id) => x.has(id) || say("add", undefined, row, [...path, id]));
    const order = [...x.keys()].filter((id) => y.has(id));
    if ([...y.keys()].filter((id) => x.has(id)).some((id, i) => id !== order[i])) say("order", a, b);
  } else if (kind(a) === 1 && kind(b) === 1) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      diff(a[k], b[k], [...path, k], out);
    }
  } else if (a !== b && text(a) !== text(b)) say(a === undefined ? "add" : b === undefined ? "remove" : "set", a, b);
  return out;
};

/** Makes one thing in `to` as it is in `from` */
const take = (to: any, from: any, { path, kind: what }: Change): void => {
  const steps = [...path], id = what === "order" ? 0 : steps.pop()!;
  for (const step of steps) [to, from] = [to, from].map((o) => (kind(o) > 1 ? rowsOf(o)?.get(step) : o?.[step]));
  const here = rowsOf(to), there = rowsOf(from);
  if (here && there) {
    const mine = [...here.keys()];
    if (what === "order") {
      // The rows that both have go into the places of these rows
      const order = [...there.keys()].filter((id) => here.has(id));
      mine.forEach((id, i) => there.has(id) && (to[i] = here.get(order.shift())));
    } else if (!there.has(id)) {
      if (here.has(id)) to.splice(mine.indexOf(id), 1);
    } else if (!here.has(id)) {
      // It goes behind the nearest one before it that is here too
      let at = 0;
      for (const x of there.keys()) {
        if (x === id) break;
        at = mine.indexOf(x) + 1 || at;
      }
      to.splice(at, 0, clone(there.get(id), true));
    }
  } else if (kind(to) === 1 && kind(from) === 1) {
    if (id in from) to[id] = clone(from[id], true);
    else delete to[id];
  }
};

/**
 * `const plan = draft(board)`: change `plan.store` like any other data, and nobody sees it. `plan.changes` says what is different.
 * `plan.accept()` puts it into the board, `plan.reject()` takes it back, both also for one change. `plan.propose(answer, asked)` is for an agent.
 *
 * copy: your own store for the draft, if it needs computed keys.
 */
export function draft<T extends object>(store: T, copy: T = createStore(clone(store, true))): Draft<T> {
  const [board, mine] = [store, copy].map((o: any) => o[NODE].s), step = () => top(mine).h?.forEach((f) => f());
  follow(copy, clone(copy), clone(store));
  // What the store had when the draft looked last
  let was = clone(store);
  const pull = () => untracked(() => {
    const now = clone(store), before = G.out;
    // For undo in the draft: what was changed until here was done there, and what comes now was not. outside() would wait for us
    step();
    G.out = also;
    follow(copy, was, now, false, true);
    step();
    G.out = before;
    was = clone(now); // because the draft has rows of `now`
  });
  return {
    store: copy,
    get changes() {
      // Who reads this wants to hear of both
      stateOf(board);
      stateOf(mine);
      return diff(was, clone(copy));
    },
    propose(answer, asked = copy as any) {
      if (kind(answer) !== 1) throw new TypeError("draft: propose() needs data, as JSON.parse() gives it");
      const next = clone(answer), now = clone(copy);
      follow(next, asked, now, false, true);
      follow(copy, now, next);
    },
    accept(change) {
      if (change) take(store, copy, change);
      else follow(store, clone(store), clone(copy));
      pull();
    },
    reject: (change) => (change ? take(copy, store, change) : follow(copy, clone(copy), clone(store))),
    end: subscribe(board, pull, true),
  };
}
