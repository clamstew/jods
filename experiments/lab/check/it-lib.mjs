// ../../../src/core/computed-value.ts
var COMPUTED_SYMBOL = /* @__PURE__ */ Symbol.for("jods.cv");

// ../../../src/core/store/engine.ts
var NODE = /* @__PURE__ */ Symbol.for("jods.n");
var KEYS = /* @__PURE__ */ Symbol();
var ALL = /* @__PURE__ */ Symbol();
var isPlain = (v, p = Object.getPrototypeOf(v)) => Array.isArray(v) || !p || p === Object.prototype;
var raw = (v) => v && v[NODE]?.o || v;
var cur;
var gen = 0;
var hold = 0;
var running;
var queue = /* @__PURE__ */ new Set();
var watch = (w, fn) => {
  const before = cur, old = w?.l;
  cur = w || null;
  if (w) w.l = [], w.g = gen;
  let ok;
  try {
    const out = fn();
    ok = 1;
    return out;
  } finally {
    cur = before;
    if (w) {
      if (!ok && old) again(old, w.l);
      relink(w, old || []);
    }
  }
};
var again = (old, to) => {
  for (let i = 0; i < old.length; i += 3) to.push(old[i], old[i + 1], peek(old[i], old[i + 1]));
};
var on = (from, w) => {
  if (from.w.has(w)) return;
  from.w.add(w);
  if (from.fn && from.w.size < 2) from.z = gen, each(from.l, (f) => on(f, from));
};
var off = (from, w) => from.w.delete(w) && from.fn && !from.w.size && each(from.l, (f) => off(f, from));
var each = (log2, fn) => {
  for (let i = 0; i < log2.length; i += 3) if (log2[i] !== log2[i - 3]) fn(log2[i]);
};
var relink = (w, old) => {
  if (w.on) each(w.l, (f) => (f.m = w.l, on(f, w)));
  each(old, (f) => f.m !== w.l && off(f, w));
};
var stop = (w) => {
  w.on = 0;
  each(w.l, (f) => off(f, w));
};
var peek = (n, k) => {
  try {
    return n.v(k);
  } catch (e) {
    return e;
  }
};
var changed = (w) => {
  const { l } = w, at = gen;
  for (let i = 0; i < l.length; i += 3) if (!(l[i].t <= w.g) && !Object.is(peek(l[i], l[i + 1]), l[i + 2])) return true;
  w.g = at;
};
var flush = () => {
  if (hold || running) return;
  let error, failed;
  const runs = /* @__PURE__ */ new Map(), more = (w) => w.on && changed(w) && (runs.set(w, (runs.get(w) || 0) + 1), runs.get(w) < 100 || console.error("[jods] A subscriber changes what it reads. Stopped after 100 times."));
  running = /* @__PURE__ */ new Set();
  for (const w of queue) {
    queue.delete(w);
    if (more(w))
      try {
        do
          w.f();
        while (more(w));
        queue.delete(w);
      } catch (e) {
        failed ||= (error = e, 1);
      }
  }
  for (const s of running) for (const w of s.w) w.p = now(s);
  running = 0;
  if (failed) throw error;
};
var wake = (n) => {
  n.t = n.s.t = ++gen;
  n.s.n++;
  const now2 = /* @__PURE__ */ new Set();
  tell(n, now2);
  tell(n.s, now2);
  for (const w of now2) w.t || (w.l.length > 99 || changed(w)) && w.f();
  flush();
};
var tell = (from, now2) => {
  for (const w of from.w)
    if (w.fn) w.z !== gen && (w.z = gen, tell(w, now2));
    else w.on ? (w.a ? now2 : queue).add(w) : from.w.delete(w);
};
var close = () => {
  if (hold) --hold;
  flush();
};
var batch = (fn) => {
  hold++;
  try {
    return fn();
  } finally {
    close();
  }
};
var read = (n, k, v) => {
  const { l } = cur;
  if (n.l !== l) n.l = l, n.c = Array.isArray(n.o) ? 0 : NaN;
  else if (n.j === k || n.c < 0) return;
  n.j = k;
  if (++n.c > 9) n.c = -1, l.push(n, ALL, n.t);
  else l.push(n, k, v);
};
var Node = class {
  constructor(o, s) {
    this.o = o;
    this.s = s;
    this.w = /* @__PURE__ */ new Set();
    this.t = gen;
    this.k = 0;
    this.x = new Proxy(o, this);
  }
  v(k) {
    return k === KEYS ? this.k : k === ALL ? this.t : raw(Reflect.get(this.o, k, this.x));
  }
  get(o, k, me) {
    if (k === NODE) return this;
    if (this.s.x === this && k in api && !(k in o)) return (...args) => api[k](this.s, ...args);
    const v = raw(Reflect.get(o, k, me));
    if (typeof v === "function") {
      if (v[COMPUTED_SYMBOL]) return cur?.l.push(this, k, v), v.call(this.s.x.x);
      if (Array.isArray(o) && mutators.includes(k))
        return (...args) => {
          args = args.map(raw);
          if (false) args.forEach((a, i) => k === "splice" && i < 2 || typeof a === "function" || checkStoreStateSerializable(a, "state[]"));
          this.s.r?.(o);
          const out = v.apply(o, args);
          this.k++;
          wake(this);
          return out === o ? this.x : out;
        };
      return v;
    }
    if (typeof k === "symbol") return v;
    if (cur) read(this, k, v);
    return typeof v === "object" && v ? this.s.wrap(v) : v;
  }
  set(o, k, v) {
    v = raw(v);
    if (false) checkStoreStateSerializable(v, String(k));
    const old = Object.getOwnPropertyDescriptor(o, k), size = o.length;
    const c = old?.value;
    if (c?.[COMPUTED_SYMBOL] && !v?.[COMPUTED_SYMBOL]) return !!c.set && (c.set.call(this.x, v), true);
    if (old && !old.get && Object.is(old.value, v)) return true;
    this.s.r?.(o);
    if (!Reflect.set(o, k, v)) return false;
    if (!old || o.length !== size) this.k++;
    wake(this);
    return true;
  }
  deleteProperty(o, k) {
    const had = Object.hasOwn(o, k);
    if (had) this.s.r?.(o);
    if (!Reflect.deleteProperty(o, k)) return false;
    if (had) this.k++, wake(this);
    return true;
  }
  keys() {
    const l = cur?.l;
    if (l && l.k !== this) l.push(l.k = this, KEYS, this.k);
  }
  has(o, k) {
    return this.keys(), k in o;
  }
  getOwnPropertyDescriptor(o, k) {
    return this.keys(), Reflect.getOwnPropertyDescriptor(o, k);
  }
  ownKeys(o) {
    return this.keys(), Reflect.ownKeys(o);
  }
};
var mutators = ["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"];
var state = (s) => watch(0, () => {
  const { o, x } = s.x, out = { ...o };
  for (const k in out) if (out[k]?.[COMPUTED_SYMBOL]) try {
    out[k] = x[k];
  } catch {
  }
  return out;
});
var now = (s) => (s.g !== gen && (s.g = gen, s.now = state(s)), s.now);
var api = {
  getState: (s) => (cur?.l.push(s, 0, s.n), { ...s.x.o }),
  toJSON: (s) => api.getState(s),
  setState(s, partial) {
    const { o, x } = s.x, prevState = { ...o }, changedKeys = /* @__PURE__ */ new Set();
    batch(() => {
      for (const [k, v] of Object.entries(partial || {})) {
        const old = o[k];
        if (old?.[COMPUTED_SYMBOL] && !v?.[COMPUTED_SYMBOL]) {
          if (false) console.warn(`[jods] setState ignored read-only computed key "${k}"`);
        } else if (!(k in o) || !Object.is(old, raw(v))) changedKeys.add(k), x[k] = v;
      }
    });
    return changedKeys.size ? { changedKeys, prevState, currentState: { ...o } } : null;
  },
  subscribe(s, fn, options) {
    const w = { on: 1, l: [], p: now(s), f() {
      const old = w.l, is = now(s), was = w.p, { n } = s;
      w.p = is;
      running && running.add(s);
      watch(w, () => {
        fn(is, was);
        if (!w.l.length) old.length ? again(old, w.l) : w.l.push(s, 0, n);
        else if (fn.length && w.l.every((from, i) => i % 3 || from.r)) w.l.push(s, 0, n);
      });
    } };
    if (options?.skipInitialCall) watch(w, () => w.l.push(s, 0, s.n));
    else
      try {
        w.f();
      } catch (e) {
        stop(w);
        throw e;
      }
    return () => stop(w);
  }
};
function createStore(initial) {
  if (false) checkStoreStateSerializable(initial);
  const nodes = /* @__PURE__ */ new WeakMap(), s = { w: /* @__PURE__ */ new Set(), n: 0, t: gen, v: () => s.n, wrap(o) {
    if (!isPlain(o)) return o;
    let n = nodes.get(o);
    if (!n) nodes.set(o, n = new Node(o, s));
    return n.x;
  } };
  s.x = new Node(Object.defineProperties({}, Object.getOwnPropertyDescriptors(initial)), s);
  return s.x.x;
}
function computed(fn) {
  const c = function(inst) {
    const me = this !== void 0 && this !== globalThis ? this : inst || c.me;
    if (c.on) return c.r;
    c.me = me;
    try {
      return c.v();
    } finally {
      cur?.l.push(c, 0, c.r);
    }
  };
  c.fn = fn;
  c.l = [];
  c.w = /* @__PURE__ */ new Set();
  c.by = c;
  c.v = () => {
    if (c.by !== c.me || c.q !== gen && !(c.w.size && c.z <= c.q) && changed(c)) {
      const old = c.l;
      c.by = c.me;
      c.on = 1;
      c.e = 0;
      const w = { l: [] };
      try {
        c.r = watch(w, () => fn.call(c.me));
      } catch (e) {
        c.r = e, c.e = 1;
      }
      c.l = w.l;
      c.g = w.g;
      if (c.w.size) relink(c, old);
      c.on = 0;
    }
    c.q = gen;
    if (c.e) throw c.r;
    return c.r;
  };
  Object.defineProperty(c, COMPUTED_SYMBOL, { value: true });
  return c;
}

// ../../../src/core/store/index.ts
function store(initialState) {
  return createStore(initialState);
}

// ../../../src/batch/index.ts
var root = (s) => {
  const n = s?.[/* @__PURE__ */ Symbol.for("jods.n")];
  if (!n || n.s.x !== n) throw new TypeError("batch expects a jods store root");
};
var batch2 = (s, fn) => (root(s), batch(fn));

// ../../../src/json/index.ts
var last = /* @__PURE__ */ new WeakMap();
function json(v, seen = /* @__PURE__ */ new Map(), root2 = v) {
  if (typeof v !== "object" || !v) return v;
  if (v instanceof Date) return v.toJSON();
  const o = raw(v);
  if (seen.has(o)) return seen.get(o);
  const old = last.get(o), list = Array.isArray(v), keys = list ? v : Object.keys(v), out = list ? [] : {}, n = keys.length;
  seen.set(o, out);
  let same = old && n === (list ? old : Object.keys(old)).length;
  for (let i = 0; i < n; i++) {
    const k = list ? i : keys[i];
    let x = v[k];
    if (typeof x === "function" && x[/* @__PURE__ */ Symbol.for("jods.cv")]) x = x.call(root2);
    out[k] = x = json(cur ? x : raw(x), seen, root2);
    if (same && !(Object.is(old[k], x) && (x !== void 0 || k in old))) same = false;
  }
  if (same) return seen.set(o, old), old;
  last.set(o, out);
  return out;
}

// ../../../src/items/index.ts
var NODE2 = /* @__PURE__ */ Symbol.for("jods.n");
var { isArray } = Array;
var isObj = (v) => v && typeof v === "object" && (isArray(v) || !Object.getPrototypeOf(v) || Object.getPrototypeOf(v) === Object.prototype);
var copy = (o) => isArray(o) ? [...o] : { ...o };
var less = (a, b) => a.p < b.p || a.p === b.p && a.e < b.e;
var logs = /* @__PURE__ */ new WeakMap();
var DAY = 864e5;
var FORGET = 30 * DAY;
var FORMAT = 5;
var HERE = {};
var time = () => Date.now() - 17e11;
var log = (s) => {
  const node = s[NODE2], top = node.o;
  let L = logs.get(top);
  if (L) return L;
  const infos = /* @__PURE__ */ new WeakMap(), names = /* @__PURE__ */ new Map(), before = /* @__PURE__ */ new Map(), on2 = /* @__PURE__ */ new Set(), me = Math.floor(Math.random() * 1e5) / 1e5, id = Math.random().toString(36).slice(2, 9);
  let clock = 0, count = 0, stamp, out, quiet;
  const uid = () => id + "." + count++;
  const wrap = node.s.wrap;
  const make = (n, o) => {
    const i = { n, o, r: isArray(o) ? /* @__PURE__ */ new Map() : void 0, a: isArray(o) && [], c: 0 };
    infos.set(o, i);
    names.set(n, i);
    return i;
  };
  const free = (all2, name) => {
    while (all2.has(name)) name += "'";
    return name;
  };
  const known = (o) => infos.get(o)?.o === o;
  const ref = (v) => infos.get(v) || v, now2 = (v) => (v = ref(v)) && names.get(v.n) === v ? v.o : v;
  const refs = (v, by) => now2(v) !== ref(v) && (ref(v).c += by);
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
  const at = (i, k) => i.a ? i.r.get(k)?.p : ref(raw(i.o[k]));
  const tick = (i, k, was, is) => {
    if (!i.a) refs(was, -1), refs(is, 1);
    else if (was == null !== (is == null)) refs(i.r.get(k).j, is == null ? -1 : 1);
    out.push([i, k, ref(was), ref(is)]);
  };
  const mark = (x, t, q) => (x.t = t, x.q = q);
  const note = (i, k, was, is) => (i.a ? mark(i.r.get(k), stamp, is) : (i.r ||= /* @__PURE__ */ new Map()).set(k, stamp), tick(i, k, was, is));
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
    for (const k of /* @__PURE__ */ new Set([...Object.keys(was), ...Object.keys(i.o)])) {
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
    const old = i.a, is = i.o.map(raw), left = /* @__PURE__ */ new Map(), ids = /* @__PURE__ */ new Map();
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
    for (const x of gone) if (x.v?.id !== void 0 && !ids.has(x.v.id)) ids.set(x.v.id, x);
    is.slice(from, to).forEach((v, k) => {
      let x = next[k];
      if (!x && isObj(v) && !known(v)) {
        x = v.id !== void 0 ? ids.get(v.id) : old.length === is.length && old[from + k];
        if (x && gone.has(x) && twin(x.v, v)) gone.delete(x), become(x.v, v), x.v = v;
        else x = 0;
      }
      if (!x) {
        let e = isObj(v) ? add(v, uid()).n : uid();
        x = i.r.get(e);
        if (x?.p != null) e = uid(), x = 0;
        if (!x) put(i, x = { e, v });
        x.v = v;
      }
      next[k] = x;
    });
    for (const x of gone) {
      const was = x.p;
      x.p = null;
      note(i, x.e, was, null);
    }
    const a = i.a = [...old.slice(0, from), ...next, ...old.slice(end)];
    for (let k = from, b = from; k < a.length; k++) {
      const x = a[k], y = a[k + 1], prev = a[k - 1];
      const after = (x2) => x2.p != null && (!prev || less(prev, x2));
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
  const begin = () => (stamp = clock = Math.floor(Math.max(clock + 1, time())) + me, out = []);
  const homes = (j) => {
    let best;
    for (const [i, x] of j.w) if (!x.m && (!best || (x.t - best.t || (x.q != null) - (best.q != null) || (x.e + i.n > best.k ? 1 : -1)) > 0)) best = { x, t: x.t, q: x.q, k: x.e + i.n };
    for (const [i, x] of j.w) {
      const was = x.p, is = x.m || x === best.x ? x.q : null;
      if ((x.p = is) !== was && (is != null || was != null)) lists.add(i), tick(i, x.e, was, is);
    }
  };
  const tell2 = (from) => {
    const step = out;
    out = 0;
    if (step[0]) for (const fn of on2) fn(step, from);
  };
  const settle = () => {
    if (!before.size) return;
    begin();
    for (const [o, was] of before) {
      before.delete(o);
      const i = infos.get(o);
      if (i?.o === o) diff(i, was);
      else if (i && !i.a) for (const k in o) Object.is(o[k], was[k]) || (wrap(i.o)[k] = o[k]);
    }
    for (const [i, e, was] of out) {
      const x = i.a && i.r.get(e);
      if (x && was == null && x.p != null && x.j?.w.some(([, y]) => y !== x && y.p != null)) x.m = 1;
    }
    tell2();
  };
  const lists = /* @__PURE__ */ new Set();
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
      (i.r ||= /* @__PURE__ */ new Map()).set(k, t);
      const x = wrap(i.o);
      v === void 0 ? delete x[k] : x[k] = now2(v);
    }
    if (!i.a || (was ?? null) === v || !i.r.get(k).j) tick(i, k, was, v);
  };
  const write = (from, fn) => {
    settle();
    begin();
    batch(() => {
      quiet = 1;
      try {
        fn();
        for (const i of lists) {
          i.a = [...i.r.values()].filter((x) => x.p != null).sort((a2, b2) => less(a2, b2) ? -1 : 1);
          const { o } = i, is = i.a.map((x) => x.j?.o || x.v);
          let k = 0, a = o.length, b = is.length;
          while (k < a && k < b && raw(o[k]) === is[k]) k++;
          while (a > k && b > k && raw(o[a - 1]) === is[b - 1]) a--, b--;
          if (a > k || b > k) wrap(o).splice(k, a - k, ...is.slice(k, b));
          i.a.forEach((x, k2) => x.v = is[k2]);
        }
      } finally {
        lists.clear();
        quiet = 0;
      }
      tell2(from);
    });
  };
  let stamps, seen;
  const num = (t) => t && (stamps.has(t) || stamps.set(t, stamps.size + 1), stamps.get(t));
  const pack = (v, name) => isObj(v = raw(v)) ? part(add(v, uid()), 0, name) : v;
  const part = (i, keys, name) => {
    seen.add(i);
    const d = i.n === name ? {} : { n: i.n }, { n, o, r } = i;
    if (i.a) {
      d.l = [...(keys || r).keys()].map((e, k) => {
        const { q: p, t, v: value, m, j } = r.get(e), v = j?.o || value;
        if (!keys && !t && p === k && e === n + "/" + (v?.id ?? k)) return pack(v, e);
        return [e, p, num(t), ...!keys || keys.get(e) ? [pack(v, e), ...m ? [1] : []] : []];
      });
      return d;
    }
    d.o = {};
    for (const k of (keys || /* @__PURE__ */ new Set([...Object.keys(o), ...r?.keys() || []])).keys()) {
      const v = raw(o[k]), t = r?.get(k);
      if (typeof v === "function") continue;
      if (v !== void 0) d.o[k] = pack(v, n + "/" + k);
      if (t) (d.t ||= {})[k] = num(t);
    }
    return d;
  };
  const message = (fn) => {
    stamps = /* @__PURE__ */ new Map();
    seen = /* @__PURE__ */ new Set();
    const c = fn();
    return JSON.stringify({ v: FORMAT, s: [...stamps.keys()], c });
  };
  const parts = (step) => message(() => {
    const all2 = /* @__PURE__ */ new Map();
    for (const [i, k, was] of step.toReversed()) all2.has(i) || all2.set(i, /* @__PURE__ */ new Map()), all2.get(i).set(k, all2.get(i).get(k) || was == null);
    return [...all2].flatMap(([i, keys]) => seen.has(i) ? [] : [part(i, keys)]);
  });
  const forget = () => {
    const old = time() - FORGET, live = /* @__PURE__ */ new Set();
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
  const whole = () => message(() => {
    const all2 = [];
    L.hold || forget();
    all2.push(pack(top));
    for (const i of names.values()) if (!seen.has(i) && (i.a ? [...i.r.values()].some((x) => x.t) : i.r)) all2.push(part(i));
    return all2;
  });
  const merge = (text, own) => {
    const { v, s: s2, c } = JSON.parse(text), limit = time() + DAY;
    if (v !== FORMAT) throw new Error("[jods] made by another version of jods");
    if (s2.some((t) => typeof t !== "number" || !(own || t < limit))) throw new Error("[jods] a change from the future is refused");
    const at2 = (n) => n ? s2[n - 1] : 0;
    s2.forEach((t) => clock = Math.max(clock, t));
    const open2 = (d, name) => {
      if (!isObj(d)) return d;
      const n = d.n ?? name;
      if (!names.has(n)) make(n, d.l ? [] : {});
      read2(d, n);
      return names.get(n).o;
    };
    const read2 = (d, name) => {
      const n = d.n ?? name, i = names.get(n), ok = i && !i.a === !d.l;
      if (d.l) d.l.forEach((x, k) => {
        const [e, p, t, v2, m] = isArray(x) ? x : [n + "/" + (x?.o?.id ?? k), k, 0, x], has = isArray(x) ? x.length > 3 : 1, value = open2(v2, e);
        if (!ok) return;
        let y = i.r.get(e);
        if (!y) {
          if (!has) return;
          put(i, y = { e, t: -1, v: value });
        }
        const more = m && !y.m;
        if (more) y.m = 1, homes(y.j), out.push([i, e]);
        if (at2(t) > y.t) set(i, e, at2(t), p);
      });
      else for (const k of /* @__PURE__ */ new Set([...Object.keys(d.o), ...Object.keys(d.t || {})])) {
        const v2 = open2(d.o[k], n + "/" + k), t = at2(d.t?.[k]);
        if (ok && k !== "__proto__" && t > (i.r?.get(k) ?? (Object.hasOwn(i.o, k) ? 0 : -1)) && typeof raw(i.o[k]) !== "function") set(i, k, t, v2);
      }
    };
    c.forEach((d) => read2(d));
  };
  add(top, "");
  const all = node.s.all ||= /* @__PURE__ */ new Set();
  all.add((o) => quiet || before.has(o) || before.set(o, copy(o)));
  node.s.r = (o) => all.forEach((fn) => fn(o));
  s.subscribe(settle, { skipInitialCall: true });
  logs.set(top, L = { on: on2, at, set: (i, k, v) => set(i, k, stamp, v), write, merge, parts, whole, settle });
  return L;
};
var history = (s, { limit = 100, throttleMs = 0 } = {}) => {
  const L = log(s), undos = [], redos = [];
  L.hold = 1;
  let open2, timer;
  const flush2 = () => (L.settle(), clearTimeout(timer), open2 = 0);
  const fn = (step, from) => {
    if (from) return;
    redos.length = 0;
    if (open2) return void undos.at(-1).push(...step);
    undos.push(step);
    if (undos.length > limit) undos.shift();
    if (throttleMs) open2 = 1, timer = setTimeout(flush2, throttleMs);
  };
  L.on.add(fn);
  const go = (from, to) => {
    flush2();
    const step = from.pop(), back = [];
    if (!step) return;
    L.write(HERE, () => {
      const mine = new Set(step.map(([i, k]) => i.a && i.r.get(k)));
      const away = (x) => x?.j && !x.m && x.j.w.some(([, y]) => y !== x && !y.m && y.p != null && !mine.has(y));
      for (const [i, k, was, is] of step.reverse()) if (!(i.a && was != null && is == null && away(i.r.get(k))) && Object.is(L.at(i, k) ?? void 0, is ?? void 0)) back.push([i, k, is, was]), L.set(i, k, was);
    });
    to.push(back);
  };
  return {
    undo: () => go(undos, redos),
    redo: () => go(redos, undos),
    flush: flush2,
    get canUndo() {
      return undos.length > 0;
    },
    get canRedo() {
      return redos.length > 0;
    },
    clear: () => (flush2(), undos.length = redos.length = 0),
    destroy: () => (flush2(), L.on.delete(fn))
  };
};
var save = (s) => {
  const L = log(s);
  L.settle();
  return L.whole();
};
var load = (s, text) => {
  const L = log(s), data = JSON.parse(text);
  if (isArray(data?.s) && isArray(data.c) && data.v) return L.write(text, () => L.merge(text, 1));
  if (!isObj(data) || isArray(data)) throw new Error("[jods] this is not a saved store");
  for (const k in data) if (k !== "__proto__") s[k] = data[k];
  L.settle();
  return true;
};
var persist = (s, key = "jods", { storage = localStorage, debounceMs = 100 } = {}) => {
  const L = log(s);
  let last2, timer, dirty, old;
  const read2 = () => {
    const text = storage.getItem(key);
    if (!text || text === last2) return;
    last2 = text;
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
    read2();
    try {
      if (old && storage.getItem(key + ".backup") == null) storage.setItem(key + ".backup", old);
      const text = save(s);
      storage.setItem(key, text);
      last2 = text;
      dirty = old = 0;
    } catch (e) {
      console.error(e);
    }
  };
  const fn = (step, from) => (!from || from !== last2) && (dirty = 1, timer ||= setTimeout(write, debounceMs));
  const other = (e) => e.key === key && read2(), leave = () => (L.settle(), dirty && write());
  read2();
  L.on.add(fn);
  if (old) fn();
  globalThis.addEventListener?.("storage", other);
  globalThis.addEventListener?.("pagehide", leave);
  return () => {
    leave();
    L.on.delete(fn);
    globalThis.removeEventListener?.("storage", other);
    globalThis.removeEventListener?.("pagehide", leave);
  };
};
var sync = (s, socket) => {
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
export {
  batch2 as batch,
  computed,
  history,
  json,
  load,
  persist,
  save,
  store,
  sync
};
