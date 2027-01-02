// All that was changed in one store, and by whom. jods/live sends it, saves it, and makes the steps of jods/history from it.
//
// Every place in the data keeps its last change: the one with the highest number. So it does not matter in which order
// changes arrive, or how often: all who know the same changes have the same data.
// An undo is a message to yourself: it is made of new changes, and shown like those of somebody else.
import { bare, G, isPlain, NODE, note, outside, top, valueAt, type StoreSource } from "../core/store/engine";
import type { Step } from "../history/core";

/** While persist() is reading saved lines, a write here is kept and written again after that read. */
let loading = 0;
const held: (() => void)[] = [];
export const holdWrites = (on: 0 | 1): void => {
  if (on) loading++;
  else if (!--loading) try {
    for (const fn of held.splice(0)) fn();
  } finally {
    held.length = 0;
  }
};

/**
 * A new value, for a row of a list with its position. In a path, `[7]` is the row with the id 7, and `["red"]` the text "red". At the end there can be also:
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

/** Is it the same change? It can come twice, as another object. */
export const same = (a: Op | undefined, b: Op) => !!a && a[0] === b[0] && a[1] === b[1] && JSON.stringify(a[2]) === JSON.stringify(b[2]);
/** Was `a` made after `b`? */
export const later = (a: Op | undefined, b: Op | undefined): any => a && (!b || a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]));
/** 2 for a list, 1 for an object. A Date, a Map or an instance is one value. */
const shape = (v: any): number => (typeof v === "object" && v && isPlain(v) ? (Array.isArray(v) ? 2 : 1) : 0);
/** What tells a row from the others: its `id`. A text in a list is that itself, so two people can add a tag at the same time. */
export const idOf = (x: any): any => (typeof x === "string" ? x || undefined : bare(x)?.id);
const known = new WeakMap<any[], Map<any, number> | 0>();
/** Which id is where, if every item of this list has one of its own. Else the list is one value, or has places by number. */
const names = (l: any): Map<any, number> | 0 => {
  let m = shape(l) > 1 ? known.get(l) : 0;
  if (m === undefined) {
    m = new Map();
    for (let i = 0; i < l.length; i++) {
      const id = idOf(l[i]);
      m.set(typeof id === "string" || typeof id === "number" ? id : l, i);
    }
    known.set(l, m.size < l.length || m.has(l) ? (m = 0) : m);
  }
  return m!;
};
/** Somebody changed a text in its place, for example by typing. That changes the whole list: otherwise each letter would leave an old row behind. */
const typed = (a: any[], b: any[], was: any, is: any): boolean => a.length === b.length && b.some((x, i) => typeof x === "string" && x !== a[i] && !was.has(x) && !is.has(a[i]));
const isRow = Array.isArray as (step: any) => boolean;
const at = (p: Place | undefined, step: any): Place | undefined => (isRow(step) ? p?.r?.get(step[0]) : p?.c?.get(step));
const kid = (p: Place, step: any): Place => {
  let q = at(p, step);
  if (!q) {
    q = {};
    if (isRow(step)) (p.r ||= new Map()).set(step[0], q);
    else (p.c ||= new Map()).set(step, q);
  }
  return q!;
};
export const gone = (p?: Place) => p?.c?.get(true)?.o?.[3] === 0;
/** Does this say that something is gone? */
export const isEnd = ([, , path, value]: Op) => path.at(-1) === true && !value;
/** What `v` has at `step`. */
export const inner = (v: any, step: any): any => {
  if (!isRow(step)) return v && Object.hasOwn(v, step) ? v[step] : undefined;
  const m = names(v);
  return m ? v[m.get(step[0])!] : undefined;
};
/** Where a row stands. Two at one position stand in the order of their ids */
const spot = (p: Place | undefined, v: any, id: any): [number, string] => {
  const q = p?.r?.get(id);
  return [q?.c?.get(null)?.o?.[3] ?? q?.o?.[4] ?? (names(v) as any).get(id), typeof id + id];
};
const before = (a: [number, string], b: [number, string]) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
/** All changes in this place. hide: not what was inside of something that is gone. But with a set, if that is not in there: the server can still refuse that it is gone. */
export const all = (p?: Place, hide?: 1 | Set<Op>, out: Op[] = []): Op[] => {
  const end = p?.c?.get(true)?.o;
  if (hide && end?.[3] === 0 && (hide === 1 || !hide.has(end))) out.push(end);
  else {
    if (p?.o) out.push(p.o);
    for (const m of [p?.c, p?.r]) m?.forEach((q) => all(q, hide, out));
  }
  return out;
};
/**
 * What is inside of these, and not one of them. It was gone, and is there again now, or something else is in its place. So not everybody
 * knows it: a page hears only that something is gone, and what was in there leaves the device.
 */
export const inside = (r: Recorder, ops: Op[]): Op[] => {
  const said = new Set(ops);
  return ops.flatMap(([, , path, value]) => {
    const end = path.at(-1);
    return (end === true ? value : end !== null) ? all(r.place(end === true ? path.slice(0, -1) : path), 1).filter((x) => !said.has(x) && said.add(x)) : [];
  });
};
/**
 * What was deleted more than 30 days ago can go, and all but the last 999: otherwise a list where rows come and go all day gets slower
 * and slower. Not what the server has to hear of first, or what is in the data that all began with. A server does this only when it
 * starts: every page asks for all then, also one that comes back after months. Who takes something back tells what was in it.
 */
export const forget = (r: Recorder): void => {
  const found: [n: number, m: Map<any, Place>, k: any][] = [];
  const look = (p: Place, v: any): void => {
    if (p.o) v = p.o[3];
    for (const m of [p.c, p.r]) m?.forEach((q, k) => {
      const is = inner(v, m === p.r ? [k] : k);
      if (!gone(q)) look(q, is);
      else if (is === undefined && !(shared(r) && all(q).some((op) => r.wait.has(op)))) found.push([q.c!.get(true)!.o![0], m, k]);
    });
  };
  look(r.root, undefined);
  found.sort(([a], [b]) => b - a).forEach(([n, m, k], i) => {
    if (i < 999 && n > time(r) - 30 * 864e5) return;
    r.f = Math.max(r.at, r.h);
    all(m.get(k)).forEach((op) => r.wait.delete(op));
    m.delete(k);
  });
};
/** These rows of a list, as far as they are there, in their order. Without `ids` all of them. */
const rows = (p: Place | undefined, v: any, ids?: Iterable<any>): [[number, string], any][] => {
  const m = names(v) as Map<any, number>;
  return [...(ids || new Set([...m.keys(), ...(p?.r?.keys() || [])]))]
    .filter((id) => !gone(p?.r?.get(id)) && (m.has(id) || p?.r?.get(id)?.o))
    .map((id): [[number, string], any] => [spot(p, v, id), id])
    .sort(([a], [b]) => (before(a, b) ? -1 : 1));
};
/** What is at `step`, made new from all changes. p, v: the place that it is in, and the last whole value of that */
const value = (p: Place | undefined, v: any, step: any): any => (gone(at(p, step)) ? undefined : build(at(p, step), inner(v, step)));
export const build = (p: Place | undefined, v?: any): any => {
  if (p?.o) v = p.o[3];
  const type = shape(v);
  if (!type) return v;
  if (names(v)) return rows(p, v).map(([, id]) => value(p, v, [id]));
  if (type > 1) return v.map((_: any, i: number) => value(p, v, i));
  const out: any = {};
  for (const k of new Set([...Object.keys(v), ...(p?.c?.keys() || [])])) {
    const x = typeof k === "string" ? value(p, v, k) : undefined;
    if (x !== undefined) out[k] = x;
  }
  return out;
};

/** The last copy of an object. up, k: the copy that it is in, and where. at: as of this round. full: the last round that looked at all that is in it. old: 1 it was written since, 2 it is made now, or a list of those inside that were written. */
interface Copy { o: any; c: any; up?: Copy; k?: any; at?: number; n?: number; old: 0 | 1 | 2 | Copy[]; } // n: full

/** Another side: it is told of all changes. sure: the server has them. again: the server refused some, so what was told before is not right. */
export type Side = (ops: Op[], sure?: boolean, again?: boolean) => void;
export interface Recorder {
  /**
   * All changes, as a tree. It begins with what was in the store at first. Sides can begin with different data, for example after
   * a new version. One of them counts for all: that of the last start of the server. Without a server the oldest one, so what was saved. See start()
   */
  root: Place;
  sides: Set<Side>;
  /** The changes that the server does not have yet. */
  wait: Set<Op>;
  /** Replaced or pruned pending writes kept until the server answers, in case a later write is refused. */
  kept: Set<Op>;
  /** k: syncs. Active server sync connections on this store. */
  k: number;
  /** u: under. What the server said while something later of ours was in that place. It counts if the server does not take ours. */
  u: Set<Op>;
  /** n: done. By whom, and up to which number: the server has decided about these. It did not take that one, or gave it another number. */
  n: Map<string, number>;
  /** x: out. Changes the server refused. Other tabs drop these, also after a reload. */
  x: Op[];
  /** y: refuse. */
  y(ops?: Op[]): void;
  /** c: count. The highest number that we know. The next change gets a higher one, so it counts as later than all that is known here. */
  c: number;
  /**
   * How far the clock here is ahead of that of the server. Nobody knows that before its first answer. Until then the names in our
   * changes begin with "~": their numbers are by the clock of this device. clock() puts them right, and z() does it with those that
   * another tab has written before.
   */
  ahead?: number;
  clock(ahead: number): void;
  /** z: right. */
  z(ops?: Op[]): void;
  /** We know all that the server had when it had counted this far. */
  at: number;
  /** h: heard. Another tab knew all up to this number. Some of that we may know only from there. */
  h: number;
  /** f: from. What was deleted up to this number we may have forgotten. So "all that we know" is not all for somebody who knew less. */
  f: number;
  /** o: host. This is the server: what subscribers write in answer to somebody else goes to all. */
  o: boolean;
  /** l: tell. */
  l(ops: Op[], from?: Side, sure?: boolean, again?: boolean): void;
  /** e: send. Tells what was changed here since the last time. It does so by itself after each turn of the code. Who ends a side does it first. */
  e(): void;
  /** Takes in changes. from: who told us. sure: the server has them. no: these of ours are not right, it did not take them or gave them another number. only: nothing else counts, but what the server does not have yet stays. */
  take(ops: Iterable<Op>, from?: Side, sure?: boolean, no?: Op[], only?: any): void;
  place(path: any[]): Place | undefined;
  /** i: fits. Is there such a thing, or can there be one? */
  i(path: any[]): any;
  /** v: value. What is there after this change. */
  v(op: Op): any;
}
/** The time of the server, as far as we know it. */
export const time = (r: Recorder) => Date.now() - (r.ahead || 0);
let newest = 4e12;
/**
 * The name of what a store begins with. The greatest name counts: an older one, and before all of them that of a server.
 * newest: the last one that was given on this page. So two in the same millisecond have an order too, as in a test that "reloads".
 */
const start = () => " " + (newest = Math.min(newest - 1, 4e12 - Date.now())).toString(36) + Math.random().toString(36).slice(2, 8);
export const isStart = (name: string) => name < "!";
/** There is a server: what it began with counts here. */
export const shared = (r: Recorder) => !isStart(r.root.o![1]);
const recorders = new WeakMap<object, Recorder>();
/** The one recorder of this store. */
export const record = (store: any): Recorder => {
  const o = bare(store);
  let r = recorders.get(o);
  if (!r) recorders.set(o, (r = make(store)));
  return r;
};

const make = (store: any): Recorder => {
  const own: StoreSource = store[NODE].s, copies = new WeakMap<object, Copy>(), stands = new WeakMap<Op, Op>(); // stands: undo() made this change, to bring that one back
  const wait = new Set<Op>();
  const kept = new Set<Op>(); // replaced own writes and pruned pending writes (including from other tabs), kept until the server answers
  let queue: Op[] = []; // our own changes that nobody has yet
  let round = 0, marks = 0, turns: Turn[] = [], busy = 0, dry: any[][] | undefined, first: any; // dry: only the places that are different. first: what we began with. A server can know less

  /** This one was written, or something inside of it: `kid`. */
  const spoil = (e?: Copy, kid?: Copy): void => {
    if (!e || e.old === 1) return;
    if (!e.old) spoil(e.up, e);
    if (!kid) e.old = 1;
    else if (e.old) (e.old as Copy[]).push(kid);
    else e.old = [kid];
  };
  const g = top(own);
  (g.i ||= new Set()).add((n) => spoil(copies.get(n.o)));
  /** Is it still in the store? */
  const still = (e: Copy): boolean => !e.up || (still(e.up) && (bare(valueAt(e.up.o, e.k)) === e.o || Object.values(e.up.o).some((x) => bare(x) === e.o))); // the list first: when all of it is new, no row has to be looked for
  /** The same data in new objects. It runs no getter */
  const fresh = (v: any, up: any[] = []): any => {
    v = bare(v);
    if (!shape(v)) return typeof v === "function" ? undefined : v;
    if (up.includes(v)) return; // it is inside of itself
    up = [...up, v];
    if (Array.isArray(v)) return v.map((x) => fresh(x, up));
    const out: any = {};
    for (const k of Object.keys(v)) {
      const x = fresh(valueAt(v, k), up);
      if (x !== undefined) out[k] = x;
    }
    return out;
  };
  /** Something that was in here can be at another place by now. Then this has to be looked at again. */
  const whole = (e: Copy): void => {
    for (const k of Object.keys(e.o)) {
      const d = copies.get(bare(valueAt(e.o, k)));
      if (d?.up === e) whole(d);
      else if (d) spoil(e);
    }
  };
  /** A copy with all that is inside. What did not change since the copy before is the same object as there. It runs no getter */
  const copy = (v: any, s: StoreSource, up?: Copy, k?: any): any => {
    // a store inside of the store
    if (v?.[NODE]) {
      s = v[NODE].s;
      v = bare(v);
    }
    if (!shape(v)) return typeof v === "function" ? undefined : v; // a method, or a computed value, is no data
    let e = copies.get(v)!;
    if (!e) copies.set(v, (e = { o: v, c: 0, old: 1 }));
    // It comes from another place, or was away
    if (e.up && (e.up !== up || e.at! < up!.n!)) {
      e.up = undefined;
      whole(e);
    }
    e.up = up;
    e.k = k;
    e.at = round;
    const old: any = e.old, was = e.c, list = Array.isArray(v);
    if (!old) return was;
    // One of those that were written can be at another place by now. Then all in here has to be looked at
    const few = Array.isArray(old) && old.every((d: Copy) => d.up === e && bare(v[d.k]) === d.o);
    e.old = 2;
    const c: any = (e.c = list ? (few ? [...was] : []) : few ? { ...was } : {});
    for (const k of few ? old.map((d: Copy) => d.k) : list ? v.keys() : Object.keys(v)) {
      let x = list ? v[k] : valueAt(v, k);
      const d = copies.get(bare(x));
      if (d?.old === 2) continue; // it is inside of itself: nobody else gets that
      if (d?.up && (d.up === e ? d.at === round : still(d))) {
        // The same object at a second place. In a store that is shared, each place has its own
        const n = s.wrap(v)[NODE];
        G.live?.twice(e, k, d);
        note(n, k);
        x = v[k] = fresh(x);
        n.wake(list ? undefined : k);
      }
      c[k] = copy(x, s, e, k);
    }
    if (!few) e.n = round;
    if (list && few && old.every((d: Copy) => c[d.k].id === was[d.k].id)) known.set(c, names(was));
    e.old = 0;
    return c;
  };
  const now = () => (round++, copy(store, own));
  let last = now();
  const begin = start(), root: Place = { o: [0, begin, [], last] };
  const name = () => Math.random().toString(36).slice(2, 10);
  let who = "~" + name(); // the name in our changes. Without the "~" as soon as we know what time it is
  const r: Recorder = {
    root, wait, take,
    sides: new Set(),
    u: new Set(),
    n: new Map(),
    x: [],
    y: (ops) => ops?.forEach((op) => r.x.some((had) => same(had, op)) || r.x.push(op)),
    c: 0,
    at: 0,
    h: 0,
    f: 0,
    o: false,
    kept,
    k: 0, // k: syncs
    l(ops, from, sure = r.o, again) {
      if (ops[0] || again) for (const side of r.sides) if (side !== from) side(ops, sure, again);
      for (const op of ops) if (isEnd(op)) marks++;
    },
    e() {
      if (busy && !r.o) return; // what subscribers wrote in answer to the others: they do that on the other side too
      // Here, and not as soon as somebody says that something is gone: what comes with it can still say what was in there
      if (marks > 1998 && !r.o) {
        marks = 999;
        forget(r);
      }
      collect();
      send();
    },
    clock(ahead) {
      r.ahead = ahead;
      // Our next number can be lower than one that the server has changed, when a clock was wrong for some time. By the same name it would count as old
      who = r.n.has(who) ? name() : who.replace("~", "");
      r.c = 0;
      r.z(all(root));
      r.z([...wait]);
      r.z([...kept]);
    },
    z(ops) {
      ops?.forEach((op) => {
        if (r.ahead != null && op[1][0] === "~") {
          op[0] -= r.ahead;
          op[1] = op[1].slice(1);
        }
        r.c = Math.max(r.c, op[0]);
      });
    },
    place: (path) => path.reduce(at, root),
    i(path) {
      const to = thing(path), [p, v, fits] = walk(to), step = to.at(-1);
      return fits && (to === path || at(p, step)?.o || inner(v, step) !== undefined);
    },
    v(op) {
      const to = thing(op[2]), [p, v] = walk(to), step = to.at(-1);
      return to === op[2] ? op[3] : build(at(p, step), inner(v, step));
    },
  };

  /** Keeps a replaced or pruned op until the server decides: pending ones in kept, confirmed ones in r.u. */
  const hold = (op: Op): void => {
    if (wait.has(op)) { if (r.k) kept.add(op); }
    else if (shared(r) && !r.o) r.u.add(op);
    wait.delete(op);
  };
  /** Forgets changes inside of `p`. */
  const prune = (p: Place, stays: (op: Op) => any): void => {
    for (const m of [p.c, p.r]) m?.forEach((q, name) => {
      if (q.o && !stays(q.o)) {
        hold(q.o);
        delete q.o;
      }
      prune(q, stays);
      if (!q.o && !q.c?.size && !q.r?.size) m.delete(name);
    });
  };
  /** Writes a change down. False if something later is known: then it changes nothing. */
  const put = (op: Op): boolean => {
    let p = root;
    for (const step of op[2]) {
      if (later(p.o, op)) return false; // all of what it is in was made later
      p = kid(p, step);
    }
    if (!later(op, p.o)) return false;
    if (p.o && (!wait.has(p.o) || p.o[1] === op[1] || !r.k)) hold(p.o);
    p.o = op;
    prune(p, (x) => later(x, op));
    r.c = Math.max(r.c, op[0]);
    return true;
  };
  /** All that the other side has. What else it had before is gone there, for example because it lost it. Only what it has not heard of stays. */
  const replace = (ops: Op[]): Op[] => {
    // Another tab can have told us late that this waits, when the server knew already that it is gone. Then it had heard of this too
    const stay = new Set([...wait].filter((op) => {
      const end = r.place([...op[2], true])?.o;
      return !end || end[3] || wait.has(end) || later(op, end);
    }));
    if (isStart(root.o![1])) first = root.o![3];
    ops = ops.map((op) => {
      const path = op[2], old = r.place(path)?.o;
      // The server does not tell what was in there. We may still know it, for undo()
      if (isEnd(op)) all(r.place(thing(path))).forEach((x) => later(x, op) || stay.add(x));
      return same(old, op) ? (stay.add(old!), old!) : op;
    });
    prune(root, (x) => stay.has(x));
    r.u.clear();
    root.o = ops[0];
    return ops;
  };
  /**
   * Goes to what the last step of `path` is in: its place, and its last whole value. fits: this can be in there.
   * Not if it is "the row with this id", but by now that is no list with ids. l: with `find`, what the store has there
   */
  const walk = (path: any[], find?: (l: any, id: any) => any): [p: Place | undefined, v: any, fits: any, l: any] => {
    let p: Place | undefined = root, v: any, l = find && store, fits: any = 1;
    for (let i = 0; ; i++) {
      if (p?.o) v = p.o[3];
      const step = path[i];
      fits &&= isRow(step) ? names(v) : typeof step === "number" ? step < v?.length && !names(v) && shape(v) : shape(v) === 1;
      if (!fits || shape(bare(l)) !== shape(v)) l = 0; // another kind: the store still has the one before, and all of it is put in new
      if (i > path.length - 2) return [p, v, fits, l];
      l = l && (isRow(step) ? find!(l, step[0]) : l[step]);
      v = fits && inner(v, step);
      p = at(p, step);
    }
  };
  /** The path of what this is about: without `true` or `null` at the end. */
  const thing = (path: any[]) => (path.at(-1) === true || path.at(-1) === null ? path.slice(0, -1) : path);
  /** The last change of what is there. */
  const latest = (path: any[]): Op => {
    let p: Place | undefined = root, op = p.o!;
    for (const step of path) {
      p = at(p, step);
      op = p?.o || op;
    }
    return gone(p) ? p!.c!.get(true)!.o! : op;
  };
  const say = (op: Op): Op => {
    if (!r.o) wait.add(op);
    queue.push(op);
    return op;
  };
  /** Writes it down, and tells everybody. */
  const give = (op: Op): any => put(op) && say(op);
  /** A change of our own. */
  const write = (path: any[], ...value: any[]): Op => give([Math.max(r.c + 1, time(r)), who, path, ...value] as any);
  const change = (path: any[], ...value: any[]): any => {
    if (dry) return dry.push(path);
    const old = all(r.place(path)), row = content(path), op = write(path, ...value);
    for (const t of turns) if (t.turn === G.turn) t.all.push([op, old, path, row]);
    if (loading) {
      const w: typeof turns[0]["all"] = [];
      for (const t of turns) for (const e of t.all) if (e[0] === op) w.push(e);
      held.push(() => {
        let cur = op;
        if (r.place(path)?.o?.[1] !== who) {
          cur = write(path, ...value) || cur;
          show([path]);
          last = now();
          send();
        }
        for (const e of w) e[0] = cur;
      });
    }
  };
  const lost = (path: any[]) => change([...path, true], 0);
  /** All that is in there, if this path is about "is it there". */
  const content = (path: any[], hide?: 1) => (path.at(-1) === true ? all(r.place(thing(path)), hide) : []);
  /** Writes down all that is different in `b`. Both are copies. */
  const compare = (a: any, b: any, path: any[]): void => {
    const type = shape(b), [p, v] = walk([...path, 0]), m = names(v);
    if (!type || type !== shape(a) || a.id !== b.id || (type > 1 && (m ? !names(a) || !names(b) || typed(a, b, names(a), names(b)) : JSON.stringify(a) !== JSON.stringify(b)))) {
      // No ids: merging by place can keep one row twice and lose another. The whole list is one value when its JSON changed
      const step = path.at(-1);
      change(path, b, ...(isRow(step) ? [spot(...(walk(path).slice(0, 2) as [any, any]), step[0])[0]] : []));
    } else if (type > 1 && m) lists(a, b, path, (x) => spot(p, v, idOf(x)));
    else {
      for (const k in b) {
        const step = type > 1 ? +k : k, x = a[k], y = b[k];
        if (Object.is(x, y)) continue;
        if (y === undefined) lost([...path, step]);
        else compare(x, y, [...path, step]);
      }
      for (const k in a) if (!Object.hasOwn(b, k) && a[k] !== undefined) {
        // `store({ … })` has a key here that the others do not know, for example since the last version. Everybody can say that, so the greatest name counts here too
        const to = [...path, k], x = dry && first && to.reduce(inner, first);
        if (x !== undefined && !gone(r.place(to)) && give([1, begin, to, x])) compare(a[k], build(r.place(to)), to);
        else lost(to);
      }
    }
  };
  const lists = (a: any[], b: any[], path: any[], rank: (x: any) => [number, string]): void => {
    const was = names(a) as Map<any, number>, is = names(b) as Map<any, number>, all = b;
    // Rows that are the same at both ends need no look
    let i = 0, end = b.length, tight: any;
    const more = a.length - end;
    while (i < end && a[i] === b[i]) i++;
    while (end > i && end + more > i && a[end + more - 1] === b[end - 1]) end--;
    let low = b[i - 1];
    const high = b[end] || 0;
    a = a.slice(i, end + more);
    b = b.slice(i, end);
    const old = was === is ? b : b.filter((x) => was.has(idOf(x)));
    old.forEach((x, k) => {
      const y = was === is ? a[k] : a[was.get(idOf(x))! - i];
      if (x !== y) compare(y, x, [...path, [idOf(x)]]);
    });
    if (was === is) return;
    if (dry) return void change([...path, [0], null]); // show() looks at all of the list
    for (const x of a) if (!is.has(idOf(x))) lost([...path, [idOf(x)]]);
    const stay = new Set(old), ends: any[] = [];
    if (a.filter((x) => is.has(idOf(x))).some((x, k) => idOf(x) !== idOf(old[k]))) {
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
    let run: any[] = [];
    const move = (x: any, to: number, id = idOf(x)) => (was.has(id) ? change([...path, [id], null], to) : change([...path, [id]], x, to));
    for (const x of [...b, high]) {
      if (x && x !== high && !stay.has(x)) run.push(x);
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
    if (tight) all.forEach((x, i) => change([...path, [idOf(x)], null], i));
  };
  /** Writes down what was changed here since the last time. */
  function collect(): void {
    const is = now();
    if (is !== last) compare(last, is, []);
    last = is;
  }

  /** Makes the store show what was changed at these places. */
  const show = (paths: any[][]): void => {
    const lists = new Map<any, [p: Place | undefined, v: any, fresh: Map<any, boolean>]>(), maps = new Map<any, Map<any, any>>();
    const find = (l: any, id: any) => {
      let m = maps.get(l);
      if (!m) maps.set(l, (m = new Map(bare(l).map((x: any) => [idOf(x), x]))));
      return own.wrap(m.get(id));
    };
    for (const path of paths) {
      const to = thing(path), step = to.at(-1), [p, v, , l] = walk(to, find);
      if (!l) continue;
      if (isRow(step)) {
        if (!lists.has(l)) lists.set(l, [p, v, new Map()]);
        const fresh = lists.get(l)![2];
        fresh.set(step[0], to === path || fresh.get(step[0])!); // true: it has a new value too
      } else {
        const old = Object.getOwnPropertyDescriptor(bare(l), step), is = value(p, v, step), x = G.fit ? G.fit.field(bare(l), step, is) : is;
        if (typeof (old?.get || old?.value) === "function") continue; // a getter stays, also if it was data once. And a computed value, and a method
        if (x === undefined) delete l[step];
        else l[step] = x;
      }
    }
    for (const [l, [p, v, fresh]] of lists) {
      // The other rows stand right. These are put between them, from the end on. Many of them: all that is there is put in order, without a look at all that was ever there
      const n = l[NODE], { o } = n, had = new Map<any, any>(), every = fresh.has(0), many = every || fresh.size > o.length / 9, tail: any[] = [];
      let next = o.filter((x: any) => (!many && !fresh.has(idOf(x))) || !had.set(idOf(x), x));
      for (const [at, id] of rows(p, v, every ? undefined : new Set([...had.keys(), ...fresh.keys()])).reverse()) {
        while (next[0] && before(at, spot(p, v, idOf(next.at(-1))))) tail.push(next.pop());
        tail.push((!fresh.get(id) && had.get(id)) || value(p, v, [id]));
      }
      next = next.concat(tail.reverse());
      if (next.length === o.length && next.every((x: any, i: number) => x === o[i])) continue;
      note(n);
      o.length = 0;
      for (const x of next) {
        const is = G.fit ? G.fit.row(o, x) : x;
        if (is !== undefined) o.push(is);
      }
      n.wake();
    }
  };
  const send = (): void => {
    const ops = queue;
    queue = [];
    r.l(ops);
  };
  (g.h ||= new Set()).add(r.e);
  const has = (op: Op) => [...wait].some((had) => same(had, op));
  const drop = (op: Op, from = wait): boolean => {
    let hit = false;
    for (const had of from) if (same(had, op)) hit = from.delete(had);
    return hit;
  };
  function take(ops: Iterable<Op>, from?: Side, sure = r.o, no: Op[] = [], only?: any): void {
    const fresh: Op[] = [], known: Op[] = [], more = new Set<Op>(), head = (ops as Op[])[0], all = only || (head && !head[2].length && !same(root.o, head));
    busy++;
    try { outside(() => {
      collect();
      if (all) ops = replace(ops as Op[]);
      for (const op of no) {
        const p = r.place(op[2]); // same(): the refused change can be another object, from another tab
        if (same(p?.o, op)) {
          wait.delete(p!.o!);
          delete p!.o;
        }
        drop(op);
        drop(op, kept);
        drop(op, r.u);
      }
      for (const op of ops) {
        if (op[2].includes("__proto__") || r.x.some((had) => same(had, op))) continue;
        if (loading) for (const t of turns) for (const e of t.all) if (JSON.stringify(e[2]) === JSON.stringify(op[2]) && later(op, e[1][0])) e[1] = [op];
        const old = r.place(op[2])?.o;
        if (put(op)) {
          fresh.push(op);
          if (!sure) wait.add(op);
        } else if (sure && (old && !later(old, op) ? drop(op) : wait.size && r.u.add(op))) known.push(op);
        else if (!sure && old && later(old, op) && has(old)) wait.add(op); // keep a pending loser until the later op is confirmed or refused
      }
      if (no[0]) {
        for (const op of r.u) if (put(op)) fresh.push(op);
        for (const op of [...kept].sort((a, b) => (later(b, a) ? 1 : -1))) if (put(op)) {
          fresh.push(op);
          if (!r.o) wait.add(op);
          kept.delete(op);
        }
        for (const op of [...wait]) if (put(op)) fresh.push(op); // the refused op is gone: a pending loser can count again
      }
      if (sure) {
        for (const set of [kept, r.u]) for (const had of set) {
          let p: Place | undefined = root;
          for (let i = 0; p; p = i < had[2].length ? at(p, had[2][i++]) : undefined) {
            if (p.o && !later(had, p.o) && !has(p.o)) { set.delete(had); break; } // a later write that is still waiting can still be refused
          }
        }
        for (const had of wait) {
          const now = r.place(had[2])?.o;
          if (now && !later(had, now) && !has(now)) wait.delete(had);
        }
      }
      // Another tab brought something back. Then the server may not know any more what was in there: see back()
      if (!sure) for (const op of fresh) if (op[2].at(-1) === true && op[3]) content(op[2], 1).forEach((x) => wait.has(x) || (wait.add(x), more.add(x)));
      if (all) {
        // Only what is different is written
        dry = [];
        compare(last, build(root), []);
      }
      show(dry || [...no, ...fresh].map((op) => op[2]));
      dry = undefined;
      last = now();
    }, (step) => step instanceof Turn || ![...step.values()].some(([n]) => n.s === own)); // an undo step from before we were here takes back what others did too
    } finally {
      busy--;
      dry = undefined;
    }
    if (!r.o) last = now();
    r.l([...fresh, ...known, ...more], from, sure, all || !!no[0]); // more: that tab may not know all of it, so it is sent from here
    if (!wait.size) { r.u.clear(); kept.clear(); }
    send();
  }

  /** What one turn of the code changed here: a step for jods/history. It takes back only what nobody changed since. */
  class Turn implements Step {
    all: [op: Op, old: Op[], path: any[], row: Op[]][] = []; // old: the changes that it replaced. row: what was in it, if this deleted something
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
      for (const [op, old, path, row] of done) {
        const step = path.at(-1);
        let mine = op, to = path, first: any, again = old;
        while (stands.has(mine)) mine = stands.get(mine)!;
        const [p, v, fits] = walk(thing(path));
        // It is in something that somebody else deleted. Nobody can see it now, and who takes that back wants all that was in it
        if (!fits || thing(path).slice(0, -1).some((_, i) => gone(r.place(path.slice(0, i + 1))))) continue;
        // We deleted it, and what is there is older: forget() took it away. So it is put back as it was
        if (isEnd(mine) && later(mine, latest(path))) [...row, mine].forEach(put);
        if (latest(path) !== mine) continue;
        if (old[0]?.[2].length !== path.length) {
          // Nobody had changed it before: it was as it came with all of what it is in. Or it was not there
          const row = path.at(-2);
          first = step === true ? 1 : step === null ? at(p, row)?.o?.[4] ?? (names(v) as any).get(row[0]) : inner(v, step);
          if (first === undefined) {
            to = [...path, true];
            first = 0;
            again = [];
          }
        }
        const had = all(r.place(to)), was = content(to);
        const bring = (path: any[], ...value: any[]) => {
          const op = write(path, ...value);
          paths.push(path);
          // It is there again. After a new start the server may not know any more what was in there
          if (value[0]) content(path).forEach((x) => x === op || say(x));
          return op;
        };
        if (first !== undefined) bring(to, first, ...(isRow(to.at(-1)) ? [(names(v) as any).get(step[0])] : []));
        for (const x of again) stands.set(x, bring(...(x.slice(2) as [any])));
        this.all.push([latest(to), had, to, was]);
      }
      const { gen } = G;
      show(paths);
      this.seen = G.gen > gen;
      last = now();
      if (!this.seen) send(); // nothing is different here, so no round will do it
    }
  }
  own.turn = () => {
    const t = new Turn();
    turns = [...turns.filter((x) => x.turn === G.turn), t];
    return t;
  };
  return r;
};
