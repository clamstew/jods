const a = /* @__PURE__ */ Symbol.for("jods.cv");
function ft(e) {
  return typeof e == "function" && e[a] === !0;
}
var T;
const p = /* @__PURE__ */ Symbol.for("jods.n"), S = /* @__PURE__ */ Symbol(), v = /* @__PURE__ */ Symbol(), C = /* @__PURE__ */ Symbol(), Y = (e, t = Object.getPrototypeOf(e)) => Array.isArray(e) || !t || t === Object.prototype, k = (e) => typeof e == "object" && e ? e[p] : 0, $ = (e) => {
  const t = k(e);
  return t && t.s.x === t ? t.s : void 0;
}, w = (e, t) => Object.getOwnPropertyDescriptor(e, t)?.value, O = (e) => {
  const t = k(e);
  return t && t.s.x !== t ? t.o : e;
}, B = (e) => k(e)?.o || e, ut = (e) => {
  const t = c.cur;
  c.cur = null;
  try {
    return e();
  } finally {
    c.cur = t;
  }
}, c = globalThis[T = Symbol.for("jods.5")] || (globalThis[T] = { cur: void 0, gen: 0, batches: [], dirty: /* @__PURE__ */ new Map(), copies: void 0, round: 0, lazy: /* @__PURE__ */ new Set() }), { batches: y, dirty: d, lazy: x } = c, lt = () => c.copies || (c.copies = /* @__PURE__ */ new WeakMap()), P = (e, t) => {
  const s = c.cur, i = e ? e.l : void 0;
  c.cur = e || null, e && (e.was = i, e.l = [], e.g = c.gen, e.c = 0);
  let n;
  try {
    const r = t();
    return n = 1, r;
  } finally {
    c.cur = s, e && (!n && i && G(i, e), J(e, i || []), e.was = 0);
  }
}, G = (e, t) => {
  const { l: s } = t;
  for (let i = 0; i < e.length; i += 3) s.push(e[i], e[i + 1], R(e[i], e[i + 1]));
  for (let i = s.length - e.length, n = 2; n < e.length; n += 3) Object.is(e[n], s[i + n]) || D(t, e[n - 2], e[n - 1], s[i + n]);
}, D = (e, t, s, i) => {
  if (Object(i) !== i && typeof s != "symbol") return;
  if (t.fn) return void t.l.forEach((f, l, h) => l % 3 || D(e, f, h[l + 1], i));
  for (; t.up; t = t.up) s = t.at;
  const { s: n } = t, { l: r } = e, o = c.cur;
  if (!(r.includes(n) || r.includes(n.k?.get(s) || n))) {
    if (t !== n.x || typeof s == "symbol") return j(e, n);
    c.cur = e, N(n, s, w(t.o, s)), c.cur = o;
  }
}, E = (e, t) => {
  e.ks = 0, !e.w.has(t) && (e.w.add(t), e.fn && e.w.size < 2 && (e.z = c.gen, b(e.l, (s) => E(s, e))));
}, q = (e, t) => (e.ks = 0, e.w.delete(t) && !e.w.size && // While someone reads, a slot waits: that one may have read it, and listens when it is done. The next write drops it.
(e.fn ? b(e.l, (s) => q(s, e)) : e.in && !c.cur && I(e))), I = ({ r: e, s: t, k: s }) => {
  e && x.delete(e), t.k.delete(s);
}, b = (e, t) => {
  for (let s = 0; s < e.length; s += 3) e[s] !== e[s - 3] && t(e[s]);
}, J = (e, t) => {
  const { l: s } = e;
  e.on && s.length === t.length && s.every((i, n) => n % 3 > 1 || i === t[n]) || (e.on && b(s, (i) => (i.m = s, E(i, e))), b(t, (i) => i.m !== s && q(i, e)));
}, K = (e) => {
  e.on = 0, b(e.l, (t) => q(t, e));
}, R = (e, t) => {
  try {
    return e.v(t);
  } catch (s) {
    return e.h || s;
  }
}, z = (e, t) => {
  const { l: s } = e, i = c.gen;
  for (let n = 0; n < s.length; n += 3) if (!(s[n].t <= e.g || t && s[n].fn) && !Object.is(R(s[n], s[n + 1]), s[n + 2])) return !0;
  t || (e.g = i);
}, m = (e) => {
  if (!e.b) {
    e.b = 1, e.at = c.gen;
    try {
      e.f(), e.on && c.gen !== e.g && z(e) && (e.f(), c.hint?.(e));
    } finally {
      U(e), e.b = 0;
    }
  }
}, U = (e, t) => {
  c.gen !== e.g && (V(e, t), t || (e.g = c.gen));
}, V = (e, t) => {
  const { l: s } = e, i = s.length;
  for (let n = 0; n < i; n += 3) if (!t || t.has(s[n])) {
    const r = R(s[n], s[n + 1]);
    if (Object.is(r, s[n + 2])) continue;
    s[n + 2] = r, e.on && D(e, s[n], s[n + 1], r);
  }
  s.length > i && (s.x = 0, b(s.slice(i), (n) => E(n, e)));
}, A = (e, t, s) => {
  const { s: i } = e, n = [e, i];
  n.k = s, e.t = i.t = ++c.gen;
  const r = c.copies?.get(e.o);
  r && (r.old = 1, r.up && c.round++), i.n++, i.k?.forEach((f, l) => {
    if (!f.w.size && !c.cur) return I(f);
    if (e === i.x ? !f.in.has(e.o) : !it(f, e)) {
      e === i.x && l === s && f.add(t);
      return;
    }
    f.add(t), n.push(f);
  });
  for (const f of x) {
    const l = f.deref();
    l ? l.s !== i && l.walk() : x.delete(f);
  }
  i.up?.forEach((f) => (f.add(t), n.push(f)));
  for (const f of n)
    f.in && (f.t = c.gen, f.n++);
  if (c.cur?.b && c.cur.a && n.forEach((f) => {
    var l;
    return ((l = c.cur).own || (l.own = /* @__PURE__ */ new Set())).add(f);
  }), !y.includes(i)) return F(n);
  d.has(i) || d.set(i, /* @__PURE__ */ new Map());
  const o = d.get(i);
  for (const f of n)
    o.has(f) || o.set(f, /* @__PURE__ */ new Set()), o.get(f).add(f === e ? s : void 0);
}, F = (e, t) => {
  const s = [], i = /* @__PURE__ */ new Set(), n = /* @__PURE__ */ new Set(), r = (u) => H(u, s, i, n, t ? t.get(u) : u === e[0] ? e.k : void 0);
  for (const u of e) u.at === void 0 && r(u);
  for (const u of e) u.at !== void 0 && r(u);
  const o = t && new Set(i);
  for (const u of n) i.add(u);
  for (const u of s) if (!u.b && !((u.n = 0) || u.t)) {
    const g = u.y === c.gen;
    (u.c || (u.c = z(u, g)) || g) && u.f();
  }
  const f = c.gen;
  let l, h;
  for (const u of i)
    try {
      u.on && !u.b && (z(u) || t && !(u.at > f) && o.has(u)) && m(u);
    } catch (g) {
      h || (h = (l = g, 1));
    }
  if (h) throw l;
}, L = (e, t, s) => {
  const i = e.was || e.l;
  let { x: n } = i, r = 0;
  const o = (f) => f === s || f === v || f === S || s.has?.(f);
  if (n > 31)
    for (n = i.x = /* @__PURE__ */ new Map(); r < i.length; r += 3) n.get(i[r])?.push(i[r + 1]) || n.set(i[r], [i[r + 1]]);
  if (n?.get) return n.get(t)?.some(o);
  for (i.length > 99 && (i.x = -~n); r < i.length; r += 3) if (i[r] === t && o(i[r + 1])) return !0;
}, H = (e, t, s, i, n) => {
  let r = e.w;
  if (n?.has?.(void 0) && (n = 0), n && !n.has && e.w.size > 9) {
    const o = e.ks || (e.ks = /* @__PURE__ */ new Map());
    r = o.get(n) || [...r].filter((f) => L(f, e, n)), (o.size < 50 || !r[e.w.size >> 1]) && o.set(n, r), n = 0;
  }
  for (const o of r)
    if (!o.fn && !o.on) e.w.delete(o);
    else if (!n || L(o, e, n))
      if (o.fn) {
        if (o.z === c.gen) continue;
        o.z = c.gen, H(o, t, i || s);
      } else o.a ? (i || (o.y = c.gen), t.push(o)) : s.add(o);
}, ht = (e) => e ? y.includes(e[p].s) && !e[p].s.f : y.length > 0, tt = (e) => void y.push(e[p].s), at = (e) => {
  const { s: t } = e[p];
  d.has(t) || d.set(t, /* @__PURE__ */ new Map([[t, /* @__PURE__ */ new Set([void 0])]]));
}, et = (e) => {
  const t = d.get(e);
  d.delete(e), e.f = 1;
  try {
    t && F([...t.keys()], t);
  } finally {
    e.f = 0;
  }
}, nt = () => {
  const e = y.pop();
  e && !y.includes(e) && et(e);
};
class st {
  // r: nobody looked yet at what is below it
  constructor(t, s) {
    this.s = t, this.k = s, this.w = /* @__PURE__ */ new Set(), this.in = /* @__PURE__ */ new WeakSet(), this.n = 0, this.t = c.gen;
  }
  v() {
    return this.n;
  }
  walk() {
    x.delete(this.r), this.r = void 0, this.add(w(this.s.x.o, this.k));
  }
  add(t) {
    if (this.r) return;
    const s = [t];
    for (; s.length; ) {
      if (t = s.pop(), typeof t != "object" || !t) continue;
      const i = $(t);
      if (i && (i.up || (i.up = /* @__PURE__ */ new Set())).add(this), t = B(t), !(this.in.has(t) || !Y(t))) {
        this.in.add(t);
        for (const n of Object.keys(t)) s.push(w(t, n));
      }
    }
  }
}
const Q = (e, t) => {
  if (e.in.has(t.o)) return !0;
  const { up: s } = t;
  if (!(!s || !(s === t.s.x ? t.at === e.k : Q(e, s))))
    return e.add(t.o), !0;
}, it = (e, t) => Q(e, t) || e.r && (c.cur || ![...e.w].every((s) => !s.b && t.s.w.has(s))) && (e.walk(), e.in.has(t.o)), N = (e, t, s) => {
  const i = e.k || (e.k = /* @__PURE__ */ new Map());
  let n = i.get(t);
  n || (i.set(t, n = new st(e, t)), w(e.x.o, t) === s ? x.add(n.r = new WeakRef(n)) : n.add(s)), n.l !== c.cur.l && (n.l = c.cur.l, n.l.push(n, 0, n.n));
}, X = ({ up: e, at: t, s }, i) => !!e && (e === s.x ? s.k?.get(t)?.l === i : e.l === i ? e.c === -2 : X(e, i)), Z = (e, t) => (e.l !== t && (e.l = t, e.j = S, e.c = c.cur.deep && !c.cur.a && X(e, t) ? -2 : Array.isArray(e.o) ? 0 : NaN), e.c < 0), rt = (e, t, s) => {
  const { l: i } = c.cur;
  Z(e, i) || e.j === t || (e.j = t, ++e.c > 9 ? (e.c = -1, i.push(e, v, e.t)) : i.push(e, t, s));
};
class _ {
  // q: who read this list last
  constructor(t, s, i, n) {
    this.o = t, this.s = s, this.up = i, this.at = n, this.w = /* @__PURE__ */ new Set(), this.t = c.gen, this.k = 0, this.u = 0, this.x = new Proxy(t, this);
  }
  v(t) {
    return t === S ? this.k : t === C ? this.u : t === v ? this.t : O(Reflect.get(this.o, t, this.x));
  }
  get(t, s, i) {
    if (s === p) return this;
    if (this.s.x === this && s in M && !(s in t)) return (...o) => M[s](this.s, ...o);
    const n = O(Array.isArray(t) ? t[s] : Reflect.get(t, s, i));
    if (typeof n == "function")
      return n[a] ? (c.cur?.l.push(this, s, n), n.call(this.s.x.x)) : Array.isArray(t) && ct.includes(s) ? (...o) => {
        o = o.map(O);
        const f = n.apply(t, o);
        return this.k++, this.u++, A(this, o), f === t ? this.x : f;
      } : n;
    if (typeof s == "symbol" || (c.cur && rt(this, s, n), typeof n != "object" || !n)) return n;
    const r = this.s.wrap(n, this, s);
    if (c.cur && this.s.x === this) {
      if (c.cur.deep?.includes(this.s)) N(this.s, s, n);
      else if (Array.isArray(n)) {
        const o = r[p];
        o && o.q !== c.cur.l && (o.q = c.cur.l, o.q.push(o, C, o.u));
      }
    }
    return r;
  }
  set(t, s, i) {
    i = O(i);
    const n = Object.getOwnPropertyDescriptor(t, s), r = t.length, o = n?.value;
    if (o?.[a] && !i?.[a]) return !!o.set && (o.set.call(this.x, i), !0);
    if (n && !n.get && !n.set && Object.is(o, i)) return !0;
    if (!Reflect.set(t, s, i)) return !1;
    const f = !n || t.length !== r;
    return f && this.k++, A(this, i, f && Array.isArray(t) || n?.set ? void 0 : s), !0;
  }
  deleteProperty(t, s) {
    const i = Object.hasOwn(t, s);
    return Reflect.deleteProperty(t, s) ? (i && (this.k++, this.ks = 0, A(this, void 0, s)), !0) : !1;
  }
  keys() {
    const t = c.cur?.l;
    t && t.k !== this && !(Z(this, t) && this.c === -2) && t.push(t.k = this, S, this.k);
  }
  has(t, s) {
    return this.keys(), s in t;
  }
  getOwnPropertyDescriptor(t, s) {
    return this.keys(), Reflect.getOwnPropertyDescriptor(t, s);
  }
  ownKeys(t) {
    return this.keys(), Reflect.ownKeys(t);
  }
}
const ct = ["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin"], j = (e, t, s = t.n) => {
  const { o: i } = t.x, n = c.cur;
  c.cur = e, e.l.push(t, 0, s);
  for (const r in i) {
    const o = w(i, r);
    typeof o == "object" && o && N(t, r, o);
  }
  c.cur = n;
}, ot = (e, t) => !e.a && e.deep?.[0] || t, M = {
  getState: (e) => (c.cur && j(c.cur, ot(c.cur, e)), { ...e.x.o }),
  toJSON: (e) => M.getState(e),
  subscribe(e, t, s) {
    const i = { on: 1, l: [], deep: [e], f() {
      const n = i.l, { n: r } = e;
      P(i, () => {
        if (t(), !i.l.length) {
          if (!n.length) return j(i, e, r);
          i.on && (i.l = n, V(i));
        }
      });
    } };
    if (s?.skipInitialCall) P(i, () => j(i, e));
    else
      try {
        i.b = 1, i.f(), U(i);
      } catch (n) {
        throw K(i), n;
      }
    return i.b = 0, () => K(i);
  }
}, dt = (e, t) => {
  const s = B(e);
  tt(e);
  try {
    for (const i of Object.keys(t)) {
      const n = t[i], r = s[i];
      (r?.[a] ? n?.[a] : !(i in s && Object.is(r, n))) && (e[i] = n);
    }
  } finally {
    nt();
  }
};
function pt(e) {
  const hook = globalThis.__jods;
  e = hook?.start(e) ?? e;
  const t = /* @__PURE__ */ new WeakMap(), s = { w: /* @__PURE__ */ new Set(), n: 0, t: c.gen, v: () => s.n, wrap(n, r, o) {
    let f = t.get(n);
    if (!f) {
      if (n[p] || !Y(n)) return n;
      t.set(n, f = new _(n, s, r, o));
    }
    return f.x;
  } };
  s.s = s;
  const i = Object.getOwnPropertyDescriptors(e);
  for (const n in i) {
    const { get: r, set: o, enumerable: f } = i[n];
    r && (i[n] = { value: Object.assign(function() {
      return r.call(this);
    }, { [a]: !0, set: o }), enumerable: f, configurable: !0, writable: !0 });
  }
  s.x = new _(Object.defineProperties({}, i), s), hook?.store(s.x.x);
  return s.x.x;
}
function gt(e) {
  const t = function(i) {
    const n = this !== void 0 && this !== globalThis ? this : i || t.me, r = c.cur?.l, o = (f) => {
      for (const l of f) (r.o || (r.o = /* @__PURE__ */ new Set())).add(l);
    };
    if (t.on)
      return r && (r.push(t, 0, t.r), o([t.on])), t.r;
    t.me = n;
    try {
      return t.u();
    } finally {
      if (r && t.x) {
        for (const f of t.l) r.push(f);
        o(t.x);
      } else r && r.push(t, 0, s());
    }
  };
  t.fn = e, t.l = [], t.w = /* @__PURE__ */ new Set(), t.by = t;
  const s = () => t.e || typeof t.r == "object" && t.r ? t.h : t.r;
  return t.v = () => t.on ? {} : (t.u(), s()), t.u = () => {
    const i = t.by !== t.me;
    if (i || t.x || t.q !== c.gen && !(t.w.size && t.z <= t.q && !d.size)) {
      const n = t.on = { l: [], b: 1 }, r = t.l, o = t.r;
      try {
        if (i || (t.x ? t.q !== c.gen || ![...t.x].some((f) => f.b) : z(t))) {
          t.by = t.me, t.e = 0;
          try {
            t.r = P(n, () => e.call(t.me));
          } catch (f) {
            t.r = f, t.e = 1, G(r, n);
          }
          if ((!i || o !== t.r) && (t.h = {}), t.l = n.l, t.x = n.l.o, t.x) {
            const f = /* @__PURE__ */ new Map();
            let l;
            t.l = n.l.filter((h, u, g) => {
              if (u % 3) return l;
              f.has(h) || f.set(h, /* @__PURE__ */ new Set());
              const W = f.get(h);
              return l = h !== t && !W.has(g[u + 1]), W.add(g[u + 1]), l;
            }), t.x.delete(n), t.x.size || (t.x = 0);
          }
          t.g = n.g, t.w.size && J(t, r);
        }
      } finally {
        t.on = n.b = 0;
      }
    }
    if (t.q = c.gen, t.e) throw t.r;
    return t.r;
  }, Object.defineProperty(t, a, { value: !0 }), t;
}
export {
  a as COMPUTED_SYMBOL,
  c as G,
  p as NODE,
  G as again,
  M as api,
  dt as assign,
  B as bare,
  z as changed,
  nt as close,
  gt as computed,
  lt as copiesOf,
  pt as createStore,
  et as deliver,
  ot as followed,
  ft as isComputed,
  ht as isOpen,
  Y as isPlain,
  at as later,
  tt as open,
  O as raw,
  U as settle,
  K as stop,
  $ as storeOf,
  ut as untracked,
  P as watch
};
//# sourceMappingURL=engine.js.map
