// A draft: a copy of a store whose changes wait for a yes. It is a page whose server has not answered yet:
// `wait` of its recorder is the list of what is proposed, accept is "the server took it", reject is "the server said no".
import { createStore } from "../core/store/engine";
import { all, idOf, record, type Op, type Side } from "./changes";

/** One thing that the draft would change: a key, or a whole row. */
export interface Change {
  /** Where: `["tasks", "x7", "title"]`, "x7" is the id of the row. */
  path: (string | number)[];
  /** What the store has there now, and what the draft has. `undefined`: it is not there. */
  was: any;
  is: any;
  /** "add" and "remove" are about a row or a key, "move" about the position of a row. */
  kind: "add" | "remove" | "set" | "move";
  ops: Op[];
}
export interface Draft<T> {
  /** The copy. Change it directly. What others change in the store shows here too. */
  store: T;
  /** What is different from the store. Subscribers and `render()` can follow it. */
  readonly changes: Change[];
  /** Puts one change into the store, or all of them. That is one undo step there. */
  accept(change?: Change): void;
  /** Takes one change out of the draft, or all of them. */
  reject(change?: Change): void;
  /** The draft does not follow the store any more. */
  end(): void;
}
const thing = (path: any[]) => (path.at(-1) === true || path.at(-1) === null ? path.slice(0, -1) : path);
/** What a store has there. rows: which id is which row, for each list that was asked. */
const look = (store: any, path: any[], rows: Map<any, Map<any, any>>) =>
  path.reduce((v, step) => {
    if (v == null || !Array.isArray(step)) return v != null && Object.hasOwn(v, step) ? v[step] : undefined;
    if (!rows.has(v)) rows.set(v, new Map(Array.isArray(v) ? v.map((x: any) => [idOf(x), x]) : []));
    return rows.get(v)!.get(step[0]);
  }, store);
const within = (a: any[], b: any[]) => a.length <= b.length && a.every((s, i) => (Array.isArray(s) ? s[0] === b[i]?.[0] && Array.isArray(b[i]) : s === b[i]));

/**
 * `const plan = draft(board)`: change `plan.store`, nobody sees it. `plan.changes` says what is different, `plan.accept()` puts it
 * into the board. For what an agent proposes, a form with Save and Cancel, a preview. `copy`: a store with the same computed keys.
 */
export function draft<T extends object>(store: T, copy: T = createStore({})): Draft<T> {
  const from = record(store), to = record(copy), state = createStore({ n: 0 });
  // The store counts on from what the draft wrote: so what is written there later is later
  const seen: Side = () => void (state.n++, (from.count = Math.max(from.count, to.count)));
  const pull = (no: Op[] = [], only?: 1) => to.take(all(from.root, 1), undefined, true, no, only);
  const down: Side = (ops, _, again) => {
    if (again) pull([], 1);
    else to.take(ops, undefined, true);
    state.n++;
  };
  from.send();
  pull([], 1);
  from.sides.add(down);
  to.sides.add(seen);
  const list = (): Change[] => {
    to.send();
    const ops = [...to.wait].sort((a, b) => thing(a[2]).length - thing(b[2]).length || a[0] - b[0]), out: (Change & { at: any[] })[] = [];
    for (const op of ops) {
      const at = thing(op[2]), has = out.find((c) => within(c.at, at) && (c.at.length === at.length || c.ops.some((o) => o[2].length === c.at.length || o[2].at(-1) === true)));
      if (has) has.ops.push(op);
      else out.push({ at, path: at.flat(), ops: [op], was: 0, is: 0, kind: "set" });
    }
    const rows = new Map();
    return out.filter((c) => {
      c.was = look(store, c.at, rows);
      c.is = look(copy, c.at, rows);
      c.kind = c.was === undefined ? "add" : c.is === undefined ? "remove" : c.ops.every((o) => o[2].at(-1) === null) ? "move" : "set";
      return c.was !== undefined || c.is !== undefined;
    });
  };
  const mine = (change?: Change) => (to.send(), change ? change.ops.filter((op) => to.wait.has(op)) : [...to.wait]).sort((a, b) => a[0] - b[0]);
  return {
    store: copy,
    get changes() {
      return state.n, list();
    },
    accept: (change) => from.adopt(mine(change)),
    reject: (change: any) => {
      // Only what the store has at that place is needed again: the change replaced nothing else
      if (change) to.take(all(from.place(change.at), 1), undefined, true, mine(change));
      else pull(mine());
      state.n++;
    },
    end() {
      from.sides.delete(down);
      to.sides.delete(seen);
    },
  };
}
