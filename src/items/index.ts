// @ts-nocheck
// Undo and sync that know items, not places. Every object of the store has a name. A change says: this field of
// this object, or this item of this list, with a stamp. The newest stamp wins, on every side, in any order.
import { batch, raw } from "../core/store/engine";

const NODE = Symbol.for("jods.n"), { isArray } = Array;
const isObj = (v) => v && typeof v === "object" && (isArray(v) || !Object.getPrototypeOf(v) || Object.getPrototypeOf(v) === Object.prototype);
const copy = (o) => (isArray(o) ? [...o] : { ...o });
/** The order of a list: by place, and for the same place by name. */
const less = (a, b) => a.p < b.p || (a.p === b.p && a.e < b.e);
const logs = new WeakMap();

/** One per store. An info is an object with a name: { n: name, o: object, r: stamps, or the items of a list, a: the items in order }. */
const log = (s) => {
  const node = s[NODE], top = node.o;
  let L = logs.get(top);
  if (L) return L;
  const infos = new WeakMap(), names = new Map(), before = new Map(), on = new Set(), me = Math.random(), id = me.toString(36).slice(2, 9);
  let clock = 0, count = 0, stamp, out, quiet;
  const uid = () => id + "." + count++;
  const wrap = node.s.wrap;
  const make = (n, o) => {
    const i = { n, o, r: new Map(), a: isArray(o) && [], c: 0 }; // c: in how many places it is
    infos.set(o, i);
    names.set(n, i);
    return i;
  };
  /** The same start gives the same names on every side, also when two items have the same id. */
  const free = (all, name) => {
    while (all.has(name)) name += "'";
    return name;
  };
  /** Gives `o`, and all in it, a name. */
  const known = (o) => infos.get(o)?.o === o;
  // A step keeps the info of an object, not the object: that can be replaced by a copy.
  const ref = (v) => infos.get(v) || v, now = (v) => ((v = ref(v)) && names.get(v.n) === v ? v.o : v);
  const refs = (v, by) => now(v) !== ref(v) && (ref(v).c += by);
  const add = (o, name) => {
    o = raw(o);
    if (known(o)) return infos.get(o);
    before.delete(o);
    const i = make(name, o);
    for (const k of Object.keys(o)) {
      const v = raw(o[k]), key = name + "/" + (i.a ? v?.id ?? k : k);
      if (isObj(v)) add(v, free(names, key)).c++;
      if (i.a) {
        const e = free(i.r, isObj(v) ? infos.get(v).n : key);
        i.a.push({ e, p: +k, t: 0, v });
        i.r.set(e, i.a.at(-1));
      }
    }
    return i;
  };
  /** What is in this place now: a value, or for a list the place of the item. */
  const at = (i, k) => (i.a ? i.r.get(k)?.p : ref(raw(i.o[k])));

  // From here: what changed in the store itself.
  const tick = (i, k, was, is) => {
    if (!i.a) refs(was, -1), refs(is, 1);
    else if ((was == null) !== (is == null)) refs(i.r.get(k).v, is == null ? -1 : 1);
    out.push([i, k, ref(was), ref(is)]);
  };
  const note = (i, k, was, is) => (i.a ? (i.r.get(k).t = stamp) : i.r.set(k, stamp), tick(i, k, was, is));
  /** `b` took the place of `a`, and is the same thing: a list for a list, or an object with the same id, or both without one. Not if `a` is also in another place. */
  const twin = (a, b) => isObj(a) && isArray(a) === isArray(b) && (isArray(a) || a.id === b.id) && known(a) && infos.get(a).c < 2;
  const become = (a, b) => {
    const i = infos.get(a), was = before.get(a) || a;
    before.delete(a);
    before.delete(b);
    infos.set(b, i);
    i.o = b;
    diff(i, was);
  };
  const diff = (i, was) => {
    if (i.a) return diffList(i);
    for (const k of new Set([...Object.keys(was), ...Object.keys(i.o)])) {
      const a = raw(was[k]), b = raw(i.o[k]);
      if (Object.is(a, b) || typeof b === "function") continue;
      if (isObj(b) && !known(b)) {
        if (twin(a, b)) {
          become(a, b);
          continue;
        }
        add(b, uid());
      }
      note(i, k, a, b);
    }
  };
  const diffList = (i) => {
    const old = i.a, is = i.o.map(raw), left = new Map(), ids = new Map();
    let from = 0, to = is.length, end = old.length;
    while (from < to && from < end && Object.is(old[from].v, is[from])) from++;
    while (to > from && end > from && Object.is(old[end - 1].v, is[to - 1])) to--, end--;
    const gone = new Set(old.slice(from, end));
    for (const x of gone) left.has(x.v) ? left.get(x.v).push(x) : left.set(x.v, [x]);
    const next = is.slice(from, to).map((v) => {
      const x = left.get(v)?.shift();
      gone.delete(x);
      return x;
    });
    for (const x of gone) if (x.v?.id !== undefined && !ids.has(x.v.id)) ids.set(x.v.id, x);
    is.slice(from, to).forEach((v, k) => {
      let x = next[k];
      if (!x && isObj(v) && !known(v)) {
        // A copy of an item is that item: by its id, or by its place in a list that is as long as before.
        x = v.id !== undefined ? ids.get(v.id) : old.length === is.length && old[from + k];
        if (x && gone.has(x) && twin(x.v, v)) gone.delete(x), become(x.v, v), (x.v = v);
        else x = 0;
      }
      if (!x) {
        let e = isObj(v) ? add(v, uid()).n : uid();
        x = i.r.get(e);
        if (x?.p != null) (e = uid()), (x = 0);
        if (!x) i.r.set(e, (x = { e, v }));
        x.v = v;
      }
      next[k] = x;
    });
    for (const x of gone) {
      const was = x.p;
      x.p = null;
      note(i, x.e, was, null);
    }
    const a = (i.a = [...old.slice(0, from), ...next, ...old.slice(end)]);
    // Items keep their place where they can. The others get one between their neighbours.
    for (let k = from, b = from; k < a.length; k++) {
      const x = a[k], y = a[k + 1], prev = a[k - 1];
      const after = (x) => x.p != null && (!prev || less(prev, x));
      if (after(x) && !(y && y.p != null && less(y, x) && after(y))) {
        if (k >= to) break;
        continue;
      }
      if (b <= k) b = k + 1;
      while (b < a.length && !after(a[b])) b++;
      const was = x.p ?? null, lo = prev ? prev.p : b < a.length ? a[b].p - 1 - (b - k) : -1;
      x.p = b < a.length ? lo + (a[b].p - lo) / (b - k + 1) : Math.floor(lo) + 1;
      if (prev && !less(prev, x)) x.p = prev.p + 1;
      note(i, x.e, was, x.p);
    }
  };
  const begin = () => ((stamp = clock = Math.floor(clock) + 1 + me), (out = []));
  const tell = (from) => {
    const step = out;
    out = 0;
    if (step[0]) for (const fn of on) fn(step, from);
  };
  const settle = () => {
    if (!before.size) return;
    begin();
    for (const [o, was] of before) {
      before.delete(o);
      const i = infos.get(o);
      if (i?.o === o) diff(i, was);
      // Someone kept the old copy of an item that was replaced by a new one: the write is for the item.
      else if (i && !i.a) for (const k in o) Object.is(o[k], was[k]) || (wrap(i.o)[k] = o[k]);
    }
    tell();
  };

  // From here: what changes the store.
  const lists = new Set();
  const set = (i, k, t, v) => {
    const was = at(i, k);
    if (i.a) {
      const x = i.r.get(k);
      x.p = v;
      x.t = t;
      lists.add(i);
    } else {
      i.r.set(k, t);
      const x = wrap(i.o);
      v === undefined ? delete x[k] : (x[k] = now(v));
    }
    tick(i, k, was, v);
  };
  /** Runs `fn`, which calls set() or merge(). Nobody hears of it before all of it is there. */
  const write = (from, fn) => {
    settle();
    begin();
    batch(() => {
      quiet = 1;
      try {
        fn();
        for (const i of lists) {
          i.a = [...i.r.values()].filter((x) => x.p != null).sort((a, b) => (less(a, b) ? -1 : 1));
          const { o } = i, is = i.a.map((x) => now(x.v));
          let k = 0, a = o.length, b = is.length;
          while (k < a && k < b && raw(o[k]) === is[k]) k++;
          while (a > k && b > k && raw(o[a - 1]) === is[b - 1]) a--, b--;
          if (a > k || b > k) wrap(o).splice(k, a - k, ...is.slice(k, b));
          i.a.forEach((x, k) => (x.v = is[k]));
        }
      } finally {
        lists.clear();
        quiet = 0;
      }
      tell(from);
    });
  };

  // From here: messages. An object is { n: name, l: is it a list, r: [[key, stamp, value], ...] or [[item, stamp, place, value], ...] }.
  const pack = (v) => (isObj((v = raw(v))) ? part(add(v, uid())) : v);
  let seen;
  const part = (i, keys) => (seen?.add(i), {
    n: i.n, l: +!!i.a,
    r: [...(keys?.keys() || new Set([...(i.a ? [] : Object.keys(i.o)), ...i.r.keys()]))].filter((k) => i.a || typeof raw(i.o[k]) !== "function").map((k) => {
      if (i.a) {
        const { p, t, v } = i.r.get(k);
        return p != null && (!keys || keys.get(k)) ? [k, t, p, pack(v)] : [k, t, p];
      }
      return [k, i.r.get(k) || 0, ...(i.o[k] === undefined ? [] : [pack(i.o[k])])];
    }),
  });
  const parts = (step) => {
    const all = new Map();
    for (const [i, k, was] of step.toReversed()) all.has(i) || all.set(i, new Map()), all.get(i).set(k, all.get(i).get(k) || was == null);
    // What goes as a whole, inside another object, needs no message of its own.
    seen = new Set();
    const list = [...all].flatMap(([i, keys]) => (seen.has(i) ? [] : [part(i, keys)]));
    seen = null;
    return list;
  };
  /** Everything, also changes of items that are deleted here: they may still be alive on the other side. */
  const whole = () => {
    seen = new Set();
    const all = [pack(top)];
    for (const i of names.values()) if (!seen.has(i) && i.r.size && [...i.r.values()].some((x) => (x.t ?? x) > 0)) all.push(part(i));
    seen = null;
    return all;
  };
  const open = (d) => {
    if (!isObj(d)) return d;
    const i = names.get(d.n) || make(d.n, d.l ? [] : {});
    merge(d);
    return i.o;
  };
  const merge = (d) => {
    const i = names.get(d.n);
    // Nobody here knows it. What is in it may be known.
    if (!i || !i.a === !!d.l) return d.r.forEach((x) => isObj(x.at(-1)) && merge(x.at(-1)));
    for (const [k, t, a, b] of d.r) {
      if (k === "__proto__" || !(t < 1e15)) continue;
      clock = Math.max(clock, t);
      const v = open(i.a ? b : a);
      if (i.a) {
        let x = i.r.get(k);
        if (!x && a != null && v === undefined) continue;
        if (!x) i.r.set(k, (x = { e: k, t: -1, v }));
        x.v ??= v; // a deleted item may come without its fields
        if (t > x.t) set(i, k, t, a);
      } else if (t > (i.r.get(k) ?? (Object.hasOwn(i.o, k) ? 0 : -1)) && typeof raw(i.o[k]) !== "function") set(i, k, t, v);
    }
  };

  add(top, "");
  const all = (node.s.all ||= new Set());
  all.add((o) => quiet || before.has(o) || before.set(o, copy(o)));
  node.s.r = (o) => all.forEach((fn) => fn(o));
  s.subscribe(settle, { skipInitialCall: true });
  logs.set(top, (L = { on, at, set: (i, k, v) => set(i, k, stamp, v), write, merge, parts, whole, settle }));
  return L;
};

/** Undo and redo of what this side did. What somebody else changed since then stays. */
export const history = (s, { limit = 100, throttleMs = 0 } = {}) => {
  const L = log(s), undos = [], redos = [];
  let open, timer;
  const flush = () => (L.settle(), clearTimeout(timer), (open = 0));
  const fn = (step, from) => {
    if (from) return;
    redos.length = 0;
    if (open) return void undos.at(-1).push(...step);
    undos.push(step);
    if (undos.length > limit) undos.shift();
    if (throttleMs) (open = 1), (timer = setTimeout(flush, throttleMs));
  };
  L.on.add(fn);
  const go = (from, to) => {
    flush();
    const step = from.pop(), back = [];
    if (!step) return;
    L.write(fn, () => {
      for (const [i, k, was, is] of step.reverse()) if (Object.is(L.at(i, k) ?? undefined, is ?? undefined)) back.push([i, k, is, was]), L.set(i, k, was);
    });
    to.push(back);
  };
  return {
    undo: () => go(undos, redos),
    redo: () => go(redos, undos),
    flush,
    get canUndo() { return undos.length > 0; },
    get canRedo() { return redos.length > 0; },
    clear: () => (flush(), (undos.length = redos.length = 0)),
    destroy: () => (flush(), L.on.delete(fn)),
  };
};

/** Keeps `s` the same as the store on the other end. Both can write at any time, also while there is no connection. */
export const sync = (s, socket) => {
  const L = log(s);
  const send = (changes) => {
    try {
      socket.send(JSON.stringify({ changes }));
    } catch (e) {
      console.error(e);
    }
  };
  const fn = (step, from) => from !== socket && send(L.parts(step));
  const hello = () => (L.settle(), send(L.whole()), L.on.add(fn));
  const get = ({ data }) => {
    try {
      const { changes } = JSON.parse(data);
      L.write(socket, () => changes.forEach(L.merge));
    } catch (e) {
      console.error(e);
    }
  };
  socket.addEventListener("message", get);
  socket.readyState === 0 ? socket.addEventListener("open", hello) : hello();
  return () => (L.on.delete(fn), socket.removeEventListener("message", get), socket.removeEventListener("open", hello));
};
