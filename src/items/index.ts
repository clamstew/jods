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
const DAY = 864e5, FORGET = 30 * DAY; // notes about deleted items are kept for so long
const FORMAT = 5;
const HERE = {}; // undo and redo
const time = () => Date.now() - 17e11; // shorter numbers

/** One per store. An info is an object with a name: { n: name, o: object, r: stamps, or the items of a list, a: the items in order, c: in how many places it is, w: [list, item] of every list that it is or was in }.
 * An item is { e: name, v: value, j: info of the value, t: stamp, q: the place that was written, p: the place that counts, m: put into a second list on purpose } */
const log = (s) => {
  const node = s[NODE], top = node.o;
  let L = logs.get(top);
  if (L) return L;
  const infos = new WeakMap(), names = new Map(), before = new Map(), on = new Set(), me = Math.floor(Math.random() * 1e5) / 1e5, id = Math.random().toString(36).slice(2, 9);
  let clock = 0, count = 0, stamp, out, quiet;
  const uid = () => id + "." + count++;
  const wrap = node.s.wrap;
  const make = (n, o) => {
    const i = { n, o, r: isArray(o) ? new Map() : undefined, a: isArray(o) && [], c: 0 };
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
        const x = { e, p: +k, q: +k, t: 0, v };
        if (isObj(v) && infos.get(v).w) x.m = 1;
        i.a.push(x);
        put(i, x);
      }
    }
    return i;
  };
  const put = (i, x) => (i.r.set(x.e, x), isObj(x.v) && ((x.j = infos.get(x.v)).w ||= []).push([i, x]));
  /** What is in this place now: a value, or for a list the place of the item. */
  const at = (i, k) => (i.a ? i.r.get(k)?.p : ref(raw(i.o[k])));

  // From here: what changed in the store itself.
  const tick = (i, k, was, is) => {
    if (!i.a) refs(was, -1), refs(is, 1);
    else if ((was == null) !== (is == null)) refs(i.r.get(k).j, is == null ? -1 : 1);
    out.push([i, k, ref(was), ref(is)]);
  };
  const mark = (x, t, q) => ((x.t = t), (x.q = q));
  const note = (i, k, was, is) => (i.a ? mark(i.r.get(k), stamp, is) : (i.r ||= new Map()).set(k, stamp), tick(i, k, was, is));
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
        if (!x) put(i, (x = { e, v }));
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
  const begin = () => ((stamp = clock = Math.floor(Math.max(clock + 1, time())) + me), (out = []));
  /**
   * An item is in one list: where it was put last, or nowhere when it was deleted last. So a card that two people move to
   * two lists is in one. An item that is put into a second list on purpose (m) is in both. This only looks at what is
   * known, so every side that knows the same shows the same.
   */
  const homes = (j) => {
    let best;
    for (const [i, x] of j.w) if (!x.m && (!best || (x.t - best.t || (x.q != null) - (best.q != null) || (x.e + i.n > best.k ? 1 : -1)) > 0)) best = { x, t: x.t, q: x.q, k: x.e + i.n };
    for (const [i, x] of j.w) {
      const was = x.p, is = x.m || x === best.x ? x.q : null;
      if ((x.p = is) !== was && (is != null || was != null)) lists.add(i), tick(i, x.e, was, is);
    }
  };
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
    for (const [i, e, was] of out) {
      const x = i.a && i.r.get(e);
      if (x && was == null && x.p != null && x.j?.w.some(([, y]) => y !== x && y.p != null)) x.m = 1;
    }
    tell();
  };

  // From here: what changes the store.
  const lists = new Set();
  const set = (i, k, t, v) => {
    const was = at(i, k);
    if (i.a) {
      const x = i.r.get(k);
      mark(x, t, v);
      if (x.j) homes(x.j);
      else x.p = v;
      lists.add(i);
      v = x.p;
    } else {
      (i.r ||= new Map()).set(k, t);
      const x = wrap(i.o);
      v === undefined ? delete x[k] : (x[k] = now(v));
    }
    // Also when it looks the same here: others have to hear of it.
    if (!i.a || (was ?? null) === v || !i.r.get(k).j) tick(i, k, was, v);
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
          const { o } = i, is = i.a.map((x) => x.j?.o || x.v);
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

  // From here: messages, which are also what is saved. { v: format, s: [stamp, ...], c: [part, ...] }, and a part is an object:
  // { n: name, o: { key: value }, t: { key: number of its stamp } }, or a list: { n: name, l: [[item, place, number, value, alias], ...] }.
  // What was there from the start has no stamp, and a name that follows from the place is left out.
  let stamps, seen;
  const num = (t) => t && (stamps.has(t) || stamps.set(t, stamps.size + 1), stamps.get(t));
  const pack = (v, name) => (isObj((v = raw(v))) ? part(add(v, uid()), 0, name) : v);
  const part = (i, keys, name) => {
    seen.add(i);
    const d = i.n === name ? {} : { n: i.n }, { n, o, r } = i;
    if (i.a) {
      d.l = [...(keys || r).keys()].map((e, k) => {
        const { q: p, t, v: value, m, j } = r.get(e), v = j?.o || value;
        // At its first place, never changed: the value alone.
        if (!keys && !t && p === k && e === n + "/" + (v?.id ?? k)) return pack(v, e);
        // Who knows the item needs no value. A deleted one comes with it: somebody may move it without knowing.
        return [e, p, num(t), ...(!keys || keys.get(e) ? [pack(v, e), ...(m ? [1] : [])] : [])];
      });
      return d;
    }
    d.o = {};
    for (const k of (keys || new Set([...Object.keys(o), ...(r?.keys() || [])])).keys()) {
      const v = raw(o[k]), t = r?.get(k);
      if (typeof v === "function") continue;
      if (v !== undefined) d.o[k] = pack(v, n + "/" + k);
      if (t) (d.t ||= {})[k] = num(t);
    }
    return d;
  };
  const message = (fn) => {
    stamps = new Map();
    seen = new Set();
    const c = fn();
    return JSON.stringify({ v: FORMAT, s: [...stamps.keys()], c });
  };
  const parts = (step) => message(() => {
    const all = new Map();
    for (const [i, k, was] of step.toReversed()) all.has(i) || all.set(i, new Map()), all.get(i).set(k, all.get(i).get(k) || was == null);
    // What goes as a whole, inside another object, needs no part of its own.
    return [...all].flatMap(([i, keys]) => (seen.has(i) ? [] : [part(i, keys)]));
  });
  /** Drops the notes about what was deleted long ago. Who was away for longer can bring an item back. Not with undo, which may need them. */
  const forget = () => {
    const old = time() - FORGET, live = new Set();
    const walk = (o) => {
      const i = infos.get(raw(o));
      if (!i || live.has(i)) return;
      live.add(i);
      if (!i.a) return Object.values(i.o).forEach(walk);
      for (const [e, x] of i.r) {
        const w = x.j?.w;
        if (x.p != null || !(w ? w.every(([, y]) => y.t < old) : x.t < old)) walk(x.j?.o);
        else i.r.delete(e), w && w.splice(w.findIndex(([, y]) => y === x), 1);
      }
    };
    walk(top);
    for (const [n, i] of names) if (!live.has(i) && !(i.a ? [...i.r.values()].some((x) => x.t > old) : i.r && [...i.r.values()].some((t) => t > old))) names.delete(n), infos.delete(i.o);
  };
  /** Everything, also changes of objects that are deleted here: they may still be alive on the other side. */
  const whole = () => message(() => {
    const all = [];
    L.hold || forget();
    all.push(pack(top));
    for (const i of names.values()) if (!seen.has(i) && (i.a ? [...i.r.values()].some((x) => x.t) : i.r)) all.push(part(i));
    return all;
  });
  const merge = (text, own) => {
    const { v, s, c } = JSON.parse(text), limit = time() + DAY;
    if (v !== FORMAT) throw new Error("[jods] made by another version of jods");
    // A clock that is more than a day ahead would win for ever.
    if (s.some((t) => typeof t !== "number" || !(own || t < limit))) throw new Error("[jods] a change from the future is refused");
    const at = (n) => (n ? s[n - 1] : 0);
    s.forEach((t) => (clock = Math.max(clock, t)));
    const open = (d, name) => {
      if (!isObj(d)) return d;
      const n = d.n ?? name;
      if (!names.has(n)) make(n, d.l ? [] : {});
      read(d, n);
      return names.get(n).o;
    };
    const read = (d, name) => {
      const n = d.n ?? name, i = names.get(n), ok = i && !i.a === !d.l; // not ok: nobody here knows it. What is in it may be known
      if (d.l) d.l.forEach((x, k) => {
        const [e, p, t, v, m] = isArray(x) ? x : [n + "/" + (x?.o?.id ?? k), k, 0, x], has = isArray(x) ? x.length > 3 : 1, value = open(v, e);
        if (!ok) return;
        let y = i.r.get(e);
        if (!y) {
          if (!has) return;
          put(i, (y = { e, t: -1, v: value }));
        }
        const more = m && !y.m;
        if (more) (y.m = 1), homes(y.j), out.push([i, e]);
        if (at(t) > y.t) set(i, e, at(t), p);
      });
      else for (const k of new Set([...Object.keys(d.o), ...Object.keys(d.t || {})])) {
        const v = open(d.o[k], n + "/" + k), t = at(d.t?.[k]);
        if (ok && k !== "__proto__" && t > (i.r?.get(k) ?? (Object.hasOwn(i.o, k) ? 0 : -1)) && typeof raw(i.o[k]) !== "function") set(i, k, t, v);
      }
    };
    c.forEach((d) => read(d));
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
  L.hold = 1;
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
    L.write(HERE, () => {
      const mine = new Set(step.map(([i, k]) => i.a && i.r.get(k)));
      // Not when somebody else has moved the item to another list since.
      const away = (x) => x?.j && !x.m && x.j.w.some(([, y]) => y !== x && !y.m && y.p != null && !mine.has(y));
      for (const [i, k, was, is] of step.reverse()) if (!(i.a && was != null && is == null && away(i.r.get(k))) && Object.is(L.at(i, k) ?? undefined, is ?? undefined)) back.push([i, k, is, was]), L.set(i, k, was);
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

/** Everything about `s` as text, with the notes that `load()` and `sync()` need. JSON.stringify(s) has no notes: items would come twice. */
export const save = (s) => {
  const L = log(s);
  L.settle();
  return L.whole();
};
/** Puts what `save()` gave into `s`, which starts as it always starts. Plain JSON, as 4.x saves it, counts as written now. Returns true for that. */
export const load = (s, text) => {
  const L = log(s), data = JSON.parse(text);
  if (isArray(data?.s) && isArray(data.c) && data.v) return L.write(text, () => L.merge(text, 1));
  if (!isObj(data) || isArray(data)) throw new Error("[jods] this is not a saved store");
  for (const k in data) if (k !== "__proto__") s[k] = data[k];
  L.settle();
  return true;
};
/** Loads `s` from localStorage, and saves it there after each change. Open tabs take over each other's changes. */
export const persist = (s, key = "jods", { storage = localStorage, debounceMs = 100 } = {}) => {
  const L = log(s);
  let last, timer, dirty, old; // old: stored text that this version did not write, or cannot read
  const read = () => {
    const text = storage.getItem(key);
    if (!text || text === last) return;
    last = text;
    try {
      old = load(s, text) && text;
    } catch (e) {
      old = text;
      console.error(e);
    }
  };
  const write = () => {
    clearTimeout(timer);
    timer = 0;
    read(); // another tab may have saved since
    try {
      // Never overwritten without a copy. When there is no room for the copy, nothing is saved.
      if (old && storage.getItem(key + ".backup") == null) storage.setItem(key + ".backup", old);
      const text = save(s);
      storage.setItem(key, text);
      last = text;
      dirty = old = 0;
    } catch (e) {
      console.error(e);
    }
  };
  const fn = (step, from) => (!from || from !== last) && ((dirty = 1), timer ||= setTimeout(write, debounceMs));
  const other = (e) => e.key === key && read(), leave = () => (L.settle(), dirty && write());
  read();
  L.on.add(fn);
  if (old) fn(); // in the new form, with a copy of the old one
  globalThis.addEventListener?.("storage", other);
  globalThis.addEventListener?.("pagehide", leave);
  return () => {
    leave();
    L.on.delete(fn);
    globalThis.removeEventListener?.("storage", other);
    globalThis.removeEventListener?.("pagehide", leave);
  };
};

/** Keeps `s` the same as the store on the other end. Both can write at any time, also while there is no connection. */
export const sync = (s, socket) => {
  const L = log(s);
  const send = (changes) => {
    try {
      socket.send(changes);
    } catch (e) {
      console.error(e);
    }
  };
  const fn = (step, from) => from !== socket && send(L.parts(step));
  const hello = () => (L.settle(), send(L.whole()), L.on.add(fn));
  const get = ({ data }) => {
    try {
      L.write(socket, () => L.merge(data));
    } catch (e) {
      console.error(e);
    }
  };
  socket.addEventListener("message", get);
  socket.readyState === 0 ? socket.addEventListener("open", hello) : hello();
  return () => (L.on.delete(fn), socket.removeEventListener("message", get), socket.removeEventListener("open", hello));
};
