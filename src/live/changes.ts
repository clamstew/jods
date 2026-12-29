// All that was changed in one store, and by whom. jods/live sends it, saves it, and makes the steps of jods/history from it.
//
// Every place in the data keeps its last change: the one with the highest number. So it does not matter in which order
// changes arrive, or how often: all who know the same changes have the same data.
// An undo is a message to yourself: it is made of new changes, and shown like those of somebody else.
import { bare, G, isPlain, NODE, note, outside, top, valueAt, wake, type StoreSource } from "../core/store/engine";
import type { Step } from "../history/core";

/**
 * A new value, for a row of a list with its position. In a path, `[7]` is the row with the id 7. At the end there can be also:
 * - `true`: is it there? 0 when somebody deleted it. That only hides it: who takes it back gets all that was inside, also what others changed in it since
 * - `null`: the position of this row, a number between those of its neighbors
 */
export type Op = [n: number, who: string, path: any[], value: any, position?: number];
/** o: the last change of all of it. c, r: what was changed inside since then, by key and by id. */
export interface Place {
  o?: Op;
  c?: Map<any, Place>;
  r?: Map<any, Place>;
}

/** Was `a` made after `b`? */
export const later = (a: Op | undefined, b: Op | undefined): any => a && (!b || a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]));
/** 2 for a list, 1 for an object. A Date, a Map or an instance is one value. */
const shape = (v: any): number => (typeof v === "object" && v && isPlain(v) ? (Array.isArray(v) ? 2 : 1) : 0);
const known = new WeakMap<any[], Map<any, number> | 0>();
/** Which id is where, if every item of this list has one of its own. Else the list is one value, or has places by number. */
const names = (l: any): Map<any, number> | 0 => {
  let m = shape(l) > 1 ? known.get(l) : 0;
  if (m === undefined) {
    m = new Map(l.map((x: any, i: number) => [/^(st|nu)/.test(typeof x?.id) ? x.id : l, i]));
    known.set(l, m!.size < l.length || m!.has(l) ? (m = 0) : m!);
  }
  return m!;
};
const isRow = Array.isArray as (step: any) => boolean;
const at = (p: Place | undefined, step: any): Place | undefined => (isRow(step) ? p?.r?.get(step[0]) : p?.c?.get(step));
const kid = (p: Place, step: any): Place => {
  let q = at(p, step);
  if (!q) isRow(step) ? (p.r ||= new Map()).set(step[0], (q = {})) : (p.c ||= new Map()).set(step, (q = {}));
  return q!;
};
const gone = (p?: Place) => p?.c?.get(true)?.o![3] === 0;
/** What `v` has at `step`. */
const inner = (v: any, step: any): any => (isRow(step) ? v[(names(v) as Map<any, number>).get(step[0])!] : v?.[step]);
/** Where a row stands. Two at one position stand in the order of their ids */
const spot = (p: Place | undefined, v: any, id: any): [number, string] => {
  const q = p?.r?.get(id);
  return [q?.c?.get(null)?.o![3] ?? q?.o?.[4] ?? (names(v) as any).get(id), typeof id + id];
};
const before = (a: [number, string], b: [number, string]) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
/** All changes in this place. */
export const all = (p?: Place, out: Op[] = []): Op[] => {
  if (p?.o) out.push(p.o);
  for (const m of [p?.c, p?.r]) m?.forEach((q) => all(q, out));
  return out;
};
/** Forgets what was changed in `p` before `op`. */
const prune = (p: Place, op: Op): void => {
  for (const m of [p.c, p.r]) m?.forEach((q, name) => {
    if (!later(q.o, op)) delete q.o;
    prune(q, op);
    if (!q.o && !q.c?.size && !q.r?.size) m.delete(name);
  });
};
/** The ids of a list in their order. */
const rows = (p: Place | undefined, v: any): any[] => {
  const m = names(v) as Map<any, number>;
  return [...new Set([...m.keys(), ...(p?.r?.keys() || [])])]
    .filter((id) => !gone(p?.r?.get(id)) && (m.has(id) || p?.r?.get(id)?.o))
    .map((id) => [spot(p, v, id), id] as const)
    .sort(([a], [b]) => (before(a, b) ? -1 : 1))
    .map(([, id]) => id);
};
/** What is at `step`, made new from all changes. p, v: the place that it is in, and the last whole value of that */
const value = (p: Place | undefined, v: any, step: any): any => (gone(at(p, step)) ? undefined : build(at(p, step), inner(v, step)));
export const build = (p: Place | undefined, v?: any): any => {
  if (p?.o) v = p.o[3];
  const type = shape(v);
  if (!type) return v;
  if (names(v)) return rows(p, v).map((id) => value(p, v, [id]));
  if (type > 1) return v.map((_: any, i: number) => value(p, v, i));
  const out: any = {};
  for (const k of new Set([...Object.keys(v), ...(p?.c?.keys() || [])])) {
    const x = typeof k === "string" ? value(p, v, k) : undefined;
    if (x !== undefined) out[k] = x;
  }
  return out;
};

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
  let round = 0, count = 0, turns: Turn[] = [], dry: any[][] | undefined; // dry: only the places that are different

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
    const old: any = e.old, was = e.c, list = Array.isArray(v), few = old !== 1;
    if (!old) return was;
    e.old = 2;
    const c: any = (e.c = list ? (few ? [...was] : []) : few ? { ...was } : {});
    for (const k of few ? old.filter((d: Copy) => bare(v[d.k]) === d.o).map((d: Copy) => d.k) : Object.keys(v)) {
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
      c[k] = copy(x, s, e, k);
    }
    if (list && few && old.every((d: Copy) => c[d.k].id === was[d.k].id)) known.set(c, names(was));
    e.old = 0;
    return c;
  };
  const now = () => (round++, copy(store, own));
  const r = {
    store,
    last: now(),
    /** All changes, as a tree. It begins with what was in the store at first. */
    root: {} as Place,
    who: Math.random().toString(36).slice(2, 10),
    /** The clock of somebody else is this much ahead. */
    skew: 0,
    /** Our own changes that nobody has yet. */
    queue: [] as Op[],
    put,
    collect,
    take,
    now,
  };
  r.root.o = [0, "", [], r.last];

  /** Writes a change down. False if something later is known: then it changes nothing. */
  function put(op: Op): boolean {
    let p = r.root;
    for (const step of op[2]) {
      if (later(p.o, op)) return false; // all of what it is in was made later
      p = kid(p, step);
    }
    if (!later(op, p.o)) return false;
    p.o = op;
    prune(p, op);
    count = Math.max(count, op[0]);
    return true;
  }
  /**
   * Goes to what the last step of `path` is in: its place, and its last whole value. fits: this can be in there.
   * Not if it is "the row with this id", but by now that is no list with ids. l: with `find`, what the store has there
   */
  const walk = (path: any[], find?: (l: any, id: any) => any): [p: Place | undefined, v: any, fits: any, l: any] => {
    let p: Place | undefined = r.root, v: any, l = find && store, fits: any = 1;
    for (let i = 0; ; i++) {
      if (p?.o) v = p.o[3];
      const step = path[i];
      fits &&= isRow(step) ? names(v) : typeof step === "number" ? step < v?.length && !names(v) && shape(v) : shape(v) === 1;
      if (!fits || !shape(bare(l))) l = 0;
      if (i > path.length - 2) return [p, v, fits, l];
      l = l && (isRow(step) ? find!(l, step[0]) : l[step]);
      v = fits && inner(v, step);
      p = at(p, step);
    }
  };
  /** The path of what this is about: without `true` or `null` at the end. */
  const thing = (path: any[]) => (path.at(-1) === true || path.at(-1) === null ? path.slice(0, -1) : path);
  const place = (path: any[]) => path.reduce(at, r.root) as Place | undefined;
  /** The last change of what is there. */
  const latest = (path: any[]): Op => {
    let p: Place | undefined = r.root, op = p.o!;
    for (const step of path) (p = at(p, step)), (op = p?.o || op);
    return gone(p) ? p!.c!.get(true)!.o! : op;
  };
  /** Writes down a change of our own. */
  const write = (path: any[], ...value: any[]): Op => {
    const op = [(count = Math.max(count + 1, Date.now() + r.skew)), r.who, path, ...value] as any;
    put(op);
    r.queue.push(op);
    return op;
  };
  const change = (path: any[], ...value: any[]): any => {
    if (dry) return dry.push(path);
    const old = all(place(path)), op = write(path, ...value);
    for (const t of turns) if (t.turn === G.turn) t.all.push([op, old, path]);
  };
  const lost = (path: any[]) => change([...path, true], 0);
  /** Writes down all that is different in `b`. Both are copies. */
  const compare = (a: any, b: any, path: any[]): void => {
    const type = shape(b), [p, v] = walk([...path, 0]), m = names(v);
    if (!type || type !== shape(a) || a.id !== b.id || (type > 1 && (m ? !names(a) || !names(b) : a.length !== b.length))) {
      const step = path.at(-1);
      change(path, b, ...(isRow(step) ? [spot(...(walk(path).slice(0, 2) as [any, any]), step[0])[0]] : []));
    } else if (type > 1 && m) lists(a, b, path, (x) => spot(p, v, x.id));
    else {
      for (const k in b) {
        const step = type > 1 ? +k : k, x = a[k], y = b[k];
        if (!Object.is(x, y)) y === undefined ? lost([...path, step]) : compare(x, y, [...path, step]);
      }
      for (const k in a) if (!(k in b) && a[k] !== undefined) lost([...path, k]);
    }
  };
  const lists = (a: any[], b: any[], path: any[], rank: (x: any) => [number, string]): void => {
    const was = names(a) as Map<any, number>, is = names(b) as Map<any, number>, old = was === is ? b : b.filter((x) => was.has(x.id));
    old.forEach((x, i) => {
      const y = a[was === is ? i : was.get(x.id)!];
      if (x !== y) compare(y, x, [...path, [x.id]]);
    });
    if (was === is) return;
    if (dry) return void change([...path, [0], null]); // show() looks at all of the list
    for (const x of a) if (!is.has(x.id)) lost([...path, [x.id]]);
    const stay = new Set(old), ends: any[] = [];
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
    const move = (x: any, to: number) => (was.has(x.id) ? change([...path, [x.id], null], to) : change([...path, [x.id]], x, to));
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
    if (tight) b.forEach((x, i) => change([...path, [x.id], null], i));
  };
  /** Writes down what was changed here since the last time. */
  function collect(): void {
    const is = now();
    if (is !== r.last) compare(r.last, is, []);
    r.last = is;
  }

  /** Makes the store show what was changed at these places. */
  const show = (paths: any[][]): void => {
    const lists = new Map<any, [p: Place | undefined, v: any, fresh: Set<any>]>(), maps = new Map<any, Map<any, any>>();
    const find = (l: any, id: any) => {
      let m = maps.get(l);
      if (!m) maps.set(l, (m = new Map(bare(l).map((x: any) => [bare(x)?.id, x]))));
      return own.wrap(m.get(id));
    };
    for (const path of paths) {
      const to = thing(path), step = to.at(-1), [p, v, , l] = walk(to, find);
      if (!l) continue;
      if (isRow(step)) {
        if (!lists.has(l)) lists.set(l, [p, v, new Set()]);
        if (to === path) lists.get(l)![2].add(step[0]);
      } else if (typeof bare(l)[step] !== "function") {
        const x = value(p, v, step);
        if (x === undefined) delete l[step];
        else l[step] = x;
      }
    }
    for (const [l, [p, v, fresh]] of lists) {
      const n = l[NODE], { o } = n, next = rows(p, v).map((id) => (!fresh.has(id) && bare(find(l, id))) || value(p, v, [id]));
      if (next.length === o.length && next.every((x, i) => x === bare(o[i]))) continue;
      note(n);
      o.length = 0;
      for (const x of next) o.push(x);
      wake(n);
    }
  };
  /** Takes in changes from outside. Gives those that were new. What subscribers write in answer is ours, if `answer`. */
  function take(ops: Op[], answer?: boolean): Op[] {
    let fresh: Op[] = [];
    outside(() => {
      collect(); // what was changed here before gets its number before
      fresh = ops.filter(put);
      show(fresh.flatMap(([, , path]) => {
        if (path.length) return [path];
        dry = []; // everything is new. Only what is different is written
        compare(r.last, build(r.root), []);
        const out = dry;
        dry = undefined;
        return out;
      }));
      r.last = now();
    });
    if (!answer) r.last = now();
    return fresh;
  }

  /** What one turn of the code changed here: a step for jods/history. It takes back only what nobody changed since. */
  class Turn implements Step {
    all: [op: Op, old: Op[], path: any[]][] = []; // old: the changes that it replaced
    turn = G.turn;
    seen = true; // seen: back() changed something that is in the store. Not if it was only in a row that is gone by now
    open() {
      if (this.turn === G.turn) collect();
      return this.all[0];
    }
    shows() {
      return this.seen;
    }
    at() {
      return this.all.map(([op, , path]): [any, any, any] => [path + "", 0, op[3]]);
    }
    join(next: any) {
      if (next instanceof Turn) for (const e of next.all) {
        const last = this.all.find((x) => x[0] === e[1][0] && x[2].length === e[2].length);
        if (last) last[0] = e[0];
        else this.all.push(e);
      }
    }
    back() {
      const done = this.all.reverse(), paths: any[][] = [];
      this.all = [];
      this.turn = G.turn;
      for (const [op, old, path] of done) {
        const step = path.at(-1), [p, v, fits] = walk(thing(path));
        let mine = op, to = path, first: any, again = old;
        while (stands.has(mine)) mine = stands.get(mine)!;
        if (latest(path) !== mine || !fits) continue;
        if (old[0]?.[2].length !== path.length) {
          // Nobody had changed it before: it was as it came with all of what it is in. Or it was not there
          const row = path.at(-2);
          first = step === true ? 1 : step === null ? at(p, row)?.o?.[4] ?? (names(v) as any).get(row[0]) : inner(v, step);
          if (first === undefined) (to = [...path, true]), (first = 0), (again = []);
        }
        const had = all(place(to));
        const bring = (path: any[], ...value: any[]) => (paths.push(path), write(path, ...value));
        if (first !== undefined) bring(to, first, ...(isRow(to.at(-1)) ? [(names(v) as any).get(step[0])] : []));
        for (const x of again) stands.set(x, bring(...(x.slice(2) as [any])));
        const last = latest(to);
        if (step === true && last[3]) r.queue.push(...all(place(thing(path)))); // others may have forgotten what was there
        this.all.push([last, had, to]);
      }
      const { gen } = G;
      show(paths);
      this.seen = G.gen > gen;
      r.last = now();
    }
  }
  own.turn = () => {
    const t = new Turn();
    turns = [...turns.filter((x) => x.turn === G.turn), t];
    return t;
  };
  return r;
};
