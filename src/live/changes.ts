// All that was changed in one store, and by whom. jods/live sends it, saves it, and makes the steps of jods/history from it.
//
// Every place in the data keeps its last change: the one with the highest number. So it does not matter in which order
// changes arrive, or how often: all who know the same changes have the same data. A deletion only hides what is there.
// Who takes it back gets everything that was inside, also what others changed in it since.
// An undo is a message to yourself: it is made of new changes, and shown like those of somebody else.
import { bare, G, isPlain, NODE, note, outside, top, valueAt, wake, type StoreSource } from "../core/store/engine";
import type { Step } from "../history/core";

/**
 * In a path, `[7]` is the row with the id 7.
 * - [number, who, path, value]: a new value. For a row with its position, a number between those of its neighbors
 * - [number, who, path]: it is gone
 * - [number, who, path, null, null]: it is there again, as it was
 * - [number, who, path, null, position]: the row moved
 */
export type Op = [n: number, who: string, path: any[], value?: any, position?: number | null];
/** o: its last value. m: its last move since then. g: it is gone, or it is there again, since then. c, r: what was changed inside since then, by key and by id. */
export interface Place {
  o?: Op;
  m?: Op;
  g?: Op;
  c?: Map<any, Place>;
  r?: Map<any, Place>;
}
type Kind = "o" | "m" | "g";

/** Was `a` made after `b`? */
export const later = (a: Op | undefined, b: Op | undefined): any => a && (!b || a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]));
export const kind = (op: Op): Kind => (op.length < 4 || op[4] === null ? "g" : op[3] === null && op.length > 4 ? "m" : "o");
const gone = (p?: Place) => p?.g && p.g.length < 4;
/** 2 for a list, 1 for an object. A Date, a Map or an instance is one value. */
export const shape = (v: any): number => (typeof v === "object" && v && isPlain(v) ? (Array.isArray(v) ? 2 : 1) : 0);
const known = new WeakMap<any[], Map<any, number> | 0>();
/** Which id is where, if every item of this list has one of its own. Else the list is one value, or has places by number. */
export const names = (l: any): Map<any, number> | 0 => {
  let m = shape(l) > 1 ? known.get(l) : 0;
  if (m === undefined) {
    m = new Map(l.map((x: any, i: number) => [/^(st|nu)/.test(typeof x?.id) ? x.id : l, i]));
    known.set(l, m!.size < l.length || m!.has(l) ? (m = 0) : m!);
  }
  return m!;
};
const at = (p: Place | undefined, step: any): Place | undefined => (Array.isArray(step) ? p?.r?.get(step[0]) : p?.c?.get(step));
const kid = (p: Place, step: any): Place => {
  let q = at(p, step);
  if (!q) Array.isArray(step) ? (p.r ||= new Map()).set(step[0], (q = {})) : (p.c ||= new Map()).set(step, (q = {}));
  return q!;
};
/** The last whole value of `step`. v: that of what it is in */
const base = (p: Place | undefined, v: any, step: any): any => {
  const q = at(p, step), m = names(v);
  return q?.o ? q.o[3] : !shape(v) ? undefined : Array.isArray(step) ? m && v[m.get(step[0])!] : v[step];
};
/** Where a row stands. Two at one position stand in the order of their ids */
const spot = (p: Place | undefined, v: any, id: any): [number, string] => {
  const q = p?.r?.get(id), op = q?.m || q?.o;
  return [op ? op[4]! : (names(v) as any).get(id), typeof id + id];
};
const before = (a: [number, string], b: [number, string]) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
/** All changes in this place. */
export const all = (p: Place, out: Op[] = []): Op[] => {
  for (const op of [p.o, p.m, p.g]) if (op) out.push(op);
  for (const m of [p.c, p.r]) m?.forEach((q) => all(q, out));
  return out;
};
/** Forgets what was changed in `p` before `op`. */
const prune = (p: Place, op: Op): void => {
  for (const m of [p.c, p.r]) m?.forEach((q, name) => {
    for (const k of ["o", "m", "g"] as const) if (!later(q[k], op)) delete q[k];
    prune(q, op);
    if (!q.o && !q.m && !q.g && !q.c?.size && !q.r?.size) m.delete(name);
  });
};
/** The ids of a list in their order. */
const rows = (p: Place | undefined, v: any): any[] => {
  const m = names(v) as Map<any, number>, ids = new Set([...m.keys(), ...(p?.r?.keys() || [])]);
  return [...ids]
    .filter((id) => !gone(p?.r?.get(id)) && (m.has(id) || p?.r?.get(id)?.o))
    .map((id) => [spot(p, v, id), id] as const)
    .sort(([a], [b]) => (before(a, b) ? -1 : 1))
    .map(([, id]) => id);
};
/** What is in this place, made new from all changes. v: what is there if nothing was changed */
export const build = (p: Place | undefined, v: any): any => {
  if (p?.o) v = p.o[3];
  const type = shape(v);
  if (!type) return v;
  if (names(v)) return rows(p, v).map((id) => build(p?.r?.get(id), base(undefined, v, [id])));
  if (type > 1) return v.map((x: any, i: number) => build(p?.c?.get(i), x));
  const out: any = {};
  for (const k of new Set([...Object.keys(v), ...(p?.c?.keys() || [])])) {
    const q = p?.c?.get(k), x = !gone(q) && typeof k === "string" ? build(q, v[k]) : undefined;
    if (x !== undefined) out[k] = x;
  }
  return out;
};
const day = (v: any) => (v instanceof Date ? v.toJSON() : v);
const same = (a: any, b: any) => Object.is(day(a), day(b));

/** The last copy of an object. up, k: the copy that it is in, and where. at: as of this round. old: 1 it was written since, 2 it is made now, or a list of those inside that were written. */
interface Copy { o: any; c: any; up?: Copy; k?: any; at?: number; old: 0 | 1 | 2 | Copy[]; }

const recorders = new WeakMap<object, Recorder>();
export type Recorder = ReturnType<typeof make>;
/** The one recorder of this store. */
export const record = (store: any): Recorder => {
  const o = bare(store);
  let r = recorders.get(o);
  if (!r) recorders.set(o, (r = make(store)));
  return r;
};

const make = (store: any) => {
  const own: StoreSource = store[NODE].s, copies = new WeakMap<object, Copy>(), stands = new WeakMap<Op, Op>(); // stands: undo() made this change, to bring that one back
  let round = 0, count = 0, turns: Turn[] = [];

  /** This one was written, or something inside of it: `kid`. */
  const spoil = (e?: Copy, kid?: Copy): void => {
    if (!e || e.old === 1) return;
    if (!e.old) spoil(e.up, e);
    if (!kid) e.old = 1;
    else e.old ? (e.old as Copy[]).push(kid) : (e.old = [kid]);
  };
  const g = top(own);
  (g.i ||= new Set()).add((n) => spoil(copies.get(n.o)));
  /** Is it still in the store? */
  const still = (e: Copy): boolean => !e.up || (Object.values(e.up.o).some((x) => bare(x) === e.o) && still(e.up));
  /** A copy with all that is inside. What did not change since the copy before is the same object as there. It runs no getter */
  const copy = (v: any, s: StoreSource, up?: Copy, k?: any): any => {
    if (v?.[NODE]) (s = v[NODE].s), (v = bare(v)); // a store inside of the store
    if (!shape(v)) return typeof v === "function" ? undefined : v; // a method, or a computed value, is no data
    let e = copies.get(v)!;
    if (!e) copies.set(v, (e = { o: v, c: 0, old: 1 }));
    (e.up = up), (e.k = k), (e.at = round);
    const { old } = e, was = e.c, list = Array.isArray(v);
    if (!old) return was;
    e.old = 2;
    if (old === 1) {
      e.c = list ? [] : {};
      for (const k of Object.keys(v)) {
        let x = valueAt(v, k);
        const d = copies.get(bare(x));
        if (d?.old === 2) continue; // it is inside of itself: nobody else gets that
        if (d?.up && (d.up === e ? d.at === round : still(d))) {
          // The same object at a second place. In a store that is shared, each place has its own
          const n = s.wrap(v)[NODE];
          note(n, k);
          x = v[k] = build(undefined, copy(x, s, d.up, d.k));
          wake(n, list ? undefined : k);
        }
        e.c[k] = copy(x, s, e, k);
      }
    } else {
      e.c = list ? [...was] : { ...was };
      let ids = 1;
      for (const d of old as Copy[]) if (bare(v[d.k]) === d.o) {
        const x = (e.c[d.k] = copy(v[d.k], s, e, d.k));
        if (x.id !== was[d.k].id) ids = 0;
      }
      if (list && ids) known.set(e.c, names(was));
    }
    e.old = 0;
    return e.c;
  };
  const now = () => (round++, copy(store, own));
  const r = {
    store,
    /** All changes, as a tree. */
    root: {} as Place,
    first: now(),
    last: undefined as any,
    who: Math.random().toString(36).slice(2, 10),
    /** The clock of somebody else is this much ahead. */
    skew: 0,
    /** Our own changes that nobody has yet. */
    queue: [] as Op[],
    put,
    collect,
    take,
    show,
    now,
  };
  r.last = r.first;

  /** Writes a change down. False if something later is known: then it changes nothing. */
  function put(op: Op): boolean {
    const path = op[2], k = kind(op);
    let p = r.root;
    for (const step of path.slice(0, -1)) {
      p = kid(p, step);
      if (later(p.o, op)) return false; // all of what it is in was made later
    }
    p = kid(p, path.at(-1));
    if (!later(op, p.o) || (k !== "o" && !later(op, p[k]))) return false;
    p[k] = op;
    if (k === "o") {
      if (!later(p.m, op)) delete p.m;
      if (!later(p.g, op)) delete p.g;
      prune(p, op);
    }
    count = Math.max(count, op[0]);
    return true;
  }
  /**
   * Goes to what the last step of `path` is in: its place, and its last whole value. fits: this can be in there.
   * Not if it is "the row with this id", but by now that is no list with ids. l: with `find`, what the store has there
   */
  const walk = (path: any[], find?: (l: any, id: any) => any): [p: Place | undefined, v: any, fits: boolean, l: any] => {
    let p: Place | undefined = r.root, v = r.first, l = find && store, fits = true;
    for (let i = 0; ; i++) {
      const step = path[i], row = Array.isArray(step);
      if (!(row ? names(v) : !names(v) && shape(v) === (typeof step === "number" ? 2 : 1))) fits = false;
      if (!fits || !shape(bare(l))) l = 0;
      if (i > path.length - 2) return [p, v, fits, l];
      l = l && (row ? find!(l, step[0]) : l[step]);
      v = base(p, v, step);
      p = at(p, step);
    }
  };
  /** Writes down a change of our own. */
  const write = (path: any[], ...value: any[]): Op => {
    const op = [(count = Math.max(count + 1, Date.now() + r.skew)), r.who, path, ...value] as Op;
    put(op);
    r.queue.push(op);
    return op;
  };
  /** And how to take it back. was: what was there before */
  const change = (was: any, path: any[], ...value: any[]): Op => {
    const [p, v] = walk(path), step = path.at(-1), q = at(p, step);
    if (value.length === 1 && Array.isArray(step)) value.push(spot(p, v, step[0])[0]); // a row stays where it is
    const k = kind([0, "", path, ...value] as any), old = !q ? [] : k === "o" ? all(q) : q[k] ? [q[k]!] : [], op = write(path, ...value);
    for (const t of turns) if (t.turn === G.turn) t.all.push([op, was, old]);
    return op;
  };
  /** Writes down all that is different in `b`. Both are copies. */
  const compare = (a: any, b: any, path: any[]): void => {
    const type = shape(b);
    if (!type || type !== shape(a) || a.id !== b.id) return void change(a, path, b);
    if (type > 1) {
      const m = names(walk([...path, 0])[1]);
      if (m ? !names(a) || !names(b) : a.length !== b.length) return void change(a, path, b);
      if (m) return lists(a, b, path);
    }
    for (const k in b) {
      const step = type > 1 ? +k : k, x = a[k], y = b[k];
      if (!same(x, y)) y === undefined ? change(x, [...path, step]) : compare(x, y, [...path, step]);
    }
    for (const k in a) if (!(k in b) && a[k] !== undefined) change(a[k], [...path, k]);
  };
  const lists = (a: any[], b: any[], path: any[]): void => {
    const was = names(a) as Map<any, number>, is = names(b) as Map<any, number>, old = was === is ? b : b.filter((x) => was.has(x.id));
    old.forEach((x, i) => {
      const y = a[was === is ? i : was.get(x.id)!];
      if (x !== y) compare(y, x, [...path, [x.id]]);
    });
    if (was === is) return;
    const rank = (x: any) => spot(...(walk([...path, 0]).slice(0, 2) as [Place, any]), x.id), stay = new Set(old), ends: any[] = [];
    for (const x of a) if (!is.has(x.id)) change(x, [...path, [x.id]]);
    if (a.filter((x) => is.has(x.id)).some((x, i) => x.id !== old[i].id)) {
      // The longest row of items that stand in the right order stays. The others get a new position between them
      for (const x of old) {
        const at = rank(x);
        let k = ends.length;
        while (k && !before(ends[k - 1].at, at)) k--;
        ends[k] = { x, at, before: ends[k - 1] };
      }
      stay.clear();
      for (let e = ends.at(-1); e; e = e.before) stay.add(e.x);
    }
    let low: any, run: any[] = [], tight: any;
    const move = (x: any, to: number) => (was.has(x.id) ? change(rank(x)[0], [...path, [x.id]], null, to) : change(undefined, [...path, [x.id]], x, to));
    for (const x of [...b, 0]) {
      if (x && !stay.has(x)) run.push(x);
      else {
        if (run[0]) {
          const n = run.length + 1, from = low ? rank(low)[0] : x ? rank(x)[0] - n : -1, to = x ? rank(x)[0] : from + n;
          run.forEach((x, k) => {
            const at = from + ((to - from) * (k + 1)) / n;
            if (at <= from || at >= to) tight = 1;
            move(x, at);
          });
        }
        run = [];
        low = x;
      }
    }
    if (tight) b.forEach((x, i) => change(rank(x)[0], [...path, [x.id]], null, i));
  };
  /** Writes down what was changed here since the last time. */
  function collect(): void {
    const is = now();
    if (is !== r.last) compare(r.last, is, []);
    r.last = is;
  }

  /** Makes the store show what these changes say. */
  function show(ops: Op[]): void {
    const lists = new Map<any, [p: Place | undefined, v: any, fresh: Set<any>]>(), maps = new Map<any, Map<any, any>>();
    const find = (l: any, id: any) => {
      let m = maps.get(l);
      if (!m) maps.set(l, (m = new Map(bare(l).map((x: any) => [bare(x)?.id, x]))));
      return own.wrap(m.get(id));
    };
    for (const op of ops) {
      const step = op[2].at(-1), [p, v, , l] = walk(op[2], find);
      if (!l) continue;
      const o = bare(l), q = at(p, step);
      if (Array.isArray(step)) {
        if (!lists.has(l)) lists.set(l, [p, v, new Set()]);
        if (kind(op) === "o") lists.get(l)![2].add(step[0]);
      } else if (typeof o[step] !== "function" && (!Array.isArray(o) || step < o.length)) {
        const x = gone(q) ? undefined : build(q, base(undefined, v, step));
        if (x === undefined) delete l[step];
        else l[step] = x;
      }
    }
    for (const [l, [p, v, fresh]] of lists) {
      const n = l[NODE], { o } = n;
      find(l, 0);
      const there = maps.get(l)!, next = rows(p, v).map((id) => (!fresh.has(id) && there.get(id)) || build(p?.r?.get(id), base(undefined, v, [id])));
      if (next.length === o.length && next.every((x, i) => x === o[i])) continue;
      note(n);
      o.length = 0;
      for (const x of next) o.push(x);
      wake(n);
    }
  }
  /** Takes in changes from outside. Gives those that were new. What subscribers write in answer is ours, if `answer`. */
  function take(ops: Op[], answer?: boolean): Op[] {
    let fresh: Op[] = [];
    outside(() => {
      collect(); // what was changed here before gets its number before
      fresh = ops.filter(put);
      show(fresh);
      r.last = now();
    });
    if (!answer) r.last = now();
    return fresh;
  }

  /** What one turn of the code changed here: a step for jods/history. It takes back only what nobody changed since. */
  class Turn implements Step {
    all: [op: Op, was: any, old: Op[], whole?: boolean][] = []; // was: a copy of the value from before, or the position. old: the changes that it replaced. whole: also when it is a deletion
    turn = G.turn;
    open() {
      if (this.turn === G.turn) collect();
      return this.all[0];
    }
    shows() {
      const find = (l: any, id: any) => own.wrap(bare(l).find((x: any) => bare(x)?.id === id));
      return this.all.some(([op, was]) => (kind(op) !== "o" || !same(op[3], was)) && walk(op[2], find)[3]);
    }
    at() {
      return this.all.map(([op]): [any, any, any] => [op[2].reduce(kid, r.root), kind(op), op[3]]);
    }
    join(next: any) {
      if (next instanceof Turn) for (const e of next.all) {
        const last = this.all.find((x) => x[0] === e[2][0]);
        if (last && kind(e[0]) === kind(last[0]) && kind(e[0]) !== "g") last[0] = e[0];
        else this.all.push(e);
      }
    }
    back() {
      const done = this.all.reverse(), out: Op[] = [];
      this.all = [];
      this.turn = G.turn;
      turns = [this];
      for (const [op, was, old, whole] of done) {
        const path = op[2], k = whole ? "o" : kind(op), step = path.at(-1);
        let mine = op, p: Place | undefined = r.root, last: Op | undefined;
        while (stands.has(mine)) mine = stands.get(mine)!;
        // Which change is the last one there?
        for (const step of path) (p = at(p, step)), (last = p?.o || last);
        last = (k === "m" ? p?.m : k === "g" || gone(p) ? p?.g : 0) || last;
        const [q, v, fits] = walk(path), is = gone(p) ? undefined : build(p, base(undefined, v, step)), first = base(undefined, v, step);
        if (last !== mine || !fits) continue;
        let made: Op;
        if (k === "m") made = change(spot(q, v, (step as any)[0])[0], path, null, was);
        else if (k === "g" && op.length < 4) {
          made = change(undefined, path, null, null);
          r.queue.push(...all(p!).filter((x) => x !== made)); // others may have forgotten what was there
        } else if (k === "g" || !(old[0] || first !== undefined)) made = change(is, path);
        else {
          // There was something before. All that was changed in it comes again
          const had = all(p!);
          if (!old[0] || kind(old[0]) !== "o" || old[0][2].length > path.length) (made = write(path, first, ...(Array.isArray(step) ? [(names(v) as any).get(step[0])] : []))), out.push(made);
          for (const x of old) {
            const y = write(...(x.slice(2) as [any]));
            stands.set(x, y);
            if (x[2].length === path.length && kind(x) !== "m" && !(kind(x) === "g" && x.length > 3)) made = y;
            out.push(y);
          }
          this.all.push([made!, is, had, true]);
          continue;
        }
        for (const x of old) stands.set(x, made);
        out.push(made);
      }
      show(out);
      r.last = now();
      turns = [];
    }
  }
  own.turn = () => {
    const t = new Turn();
    turns = [...turns.filter((x) => x.turn === G.turn), t];
    return t;
  };
  return r;
};
