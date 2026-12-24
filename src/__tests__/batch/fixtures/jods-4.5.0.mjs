// jods 4.5.0 as published on npm: store, computed and jods/batch in one file.
// Only for two-versions.test.ts. Do not edit.

// jods@4.5.0/dist/subscriber-bag.js
var f = null;
var u = () => f;
var g = (e) => {
  f = e;
};
var b = null;
var d = null;

// jods@4.5.0/dist/debug-yaoNX_Jv.js
var d2 = /* @__PURE__ */ Symbol.for("jods.sd");
var n = globalThis[d2] ?? (globalThis[d2] = {
  d: 0,
  p: /* @__PURE__ */ new Set(),
  c: /* @__PURE__ */ new Set(),
  a: []
});
var b2 = (e) => (
  // sc: subscriptionContext
  (e || n.w)?.bq || n
);
function m(e) {
  return e || (e = n.w), e ? !!e.bq : n.d > 0;
}
function D() {
  n.d++;
}
function E() {
  n.d && n.d--;
}
function j(e, t4) {
  b2(t4).p.add(e);
}
function w(e, t4) {
  e.__pc = 1, b2(t4).c.add(e);
}
function C() {
  let e;
  if (!n.c.size) return e;
  const t4 = [...n.c];
  n.c.clear();
  for (const r of t4)
    if (r.__pc) {
      r.__pc = 0;
      try {
        (r.__fw || r)();
      } catch (o2) {
        e ?? (e = o2);
      }
    }
  return e;
}
function N(e) {
  e.bq = { p: /* @__PURE__ */ new Set(), c: /* @__PURE__ */ new Set() }, n.a.push(e);
}
function R(e) {
  delete e.bq;
  const t4 = n.a, r = t4.lastIndexOf(e);
  r >= 0 && t4.splice(r, 1);
}
function v(e) {
  const t4 = n.h, r = n.h = {};
  try {
    e();
  } finally {
    n.h = t4;
  }
  return r.s;
}
function F(e) {
  let t4;
  return e?.forEach((r) => {
    try {
      r._j ? w(r) : r();
    } catch (o2) {
      t4 ?? (t4 = o2);
    }
  }), t4;
}
function P(e, t4) {
  let r = e;
  const o2 = /* @__PURE__ */ new Set();
  function c() {
    const s2 = u();
    return s2 && !s2._j && (o2.add(s2), c.__del && s2.tk?.add(c)), r;
  }
  function g2(s2, p) {
    var u3;
    if (!p && Object.is(r, s2)) return false;
    if (r = s2, !o2.size) return true;
    const a2 = c.sc, S2 = a2?.bq, _ = n.w;
    a2 && (n.w = a2);
    try {
      const l2 = S2?.p || (n.d && !a2 ? n.p : n.h && ((u3 = n.h).s || (u3.s = /* @__PURE__ */ new Set())));
      if (l2) {
        for (const i3 of o2)
          i3.__m ? i3() : l2.add(i3);
        return true;
      }
      for (const i3 of [...o2]) i3();
      return true;
    } finally {
      n.w = _;
    }
  }
  return c.subscribers = o2, t4 && (c.sc = t4), [c, g2];
}

// jods@4.5.0/dist/store-meta-BGvcwEmh.js
var f2 = /* @__PURE__ */ Symbol.for("jods.cv");
function a(o2) {
  return typeof o2 == "function" && o2[f2] === true;
}
function b3(o2, r) {
  const n3 = u();
  g(null);
  for (const S2 of r)
    try {
      o2[S2];
    } catch {
    }
  g(n3);
}
var m2 = /* @__PURE__ */ Symbol.for("jods.sc");
var t = /* @__PURE__ */ Symbol.for("jods.sg");
var u2 = /* @__PURE__ */ Symbol.for("jods.ss");
var E2 = /* @__PURE__ */ Symbol.for("jods.sn");
var d3 = /* @__PURE__ */ Symbol.for("jods.sq");
var i = /* @__PURE__ */ Symbol.for("jods.sq0");
function y(o2) {
  o2[t] = (o2[t] ?? 0) + 1;
}

// jods@4.5.0/dist/computed-hooks-Ce9jXFUe.js
var t2;
function s(e, o2, i3) {
  t2?.(e, o2, i3);
}

// jods@4.5.0/dist/state-Dh2SheBs.js
function V(s2) {
  return s2?.__isProxy ? s2.__raw : s2;
}
var rs = (s2) => {
  if (!s2 || typeof s2 != "object") return false;
  const e = Object.getPrototypeOf(s2);
  return e === Object.prototype || e === null;
};
var is = "push,pop,shift,unshift,splice,sort,reverse".split(",");
function H(s2, e, i3) {
  let r = e.k === s2 && e.dp;
  if (!r) {
    const f3 = s2.cbMap.get(e);
    if (!f3) return false;
    r = s2.sd.get(f3), r || s2.sd.set(f3, r = /* @__PURE__ */ new Set());
  }
  return r.add(i3), e.rec = 1, true;
}
function K(s2, e) {
  if (e._j) {
    const i3 = s2[0].subscribers;
    i3.add(s2[0].sc !== e.k && e.__fw || e), (e._fx || (e._fx = /* @__PURE__ */ new Set())).add(i3);
  }
  return s2[0]();
}
function as(s2, e) {
  const i3 = u();
  if (!i3 || H(s2, i3, e)) return;
  let r = s2.signals.get(e);
  r || (r = P(void 0, s2), r[0].__del = [e], s2.signals.set(e, r)), K(r, i3);
}
function fs(s2) {
  const e = u();
  e && K(s2.ks || (s2.ks = P(0, s2)), e);
}
function Q(s2) {
  s2?.[1]({});
}
function W(s2, e, i3, r) {
  const { signals: f3 } = s2;
  let n3 = f3.get(i3);
  if (e[i3] = r, a(r) && (s2.ck.add(i3), s(s2.proxy, i3, r)), n3 && !n3[0].__del) return n3[1](r);
  n3 || (n3 = P(void 0, s2));
  const o2 = n3[0];
  return o2.__del = 0, f3.delete(i3), f3.set(i3, n3), n3[1](r, 1), Q(s2.ks), true;
}
function J({ signals: s2, sd: e }, i3 = s2.keys()) {
  for (const r of i3) {
    const f3 = s2.get(r)?.[0];
    f3?.__del && // __del: deleted tombstone
    !f3.subscribers.size && ![...e.values()].some((n3) => n3.has(r)) && s2.delete(r);
  }
}
function os(s2, e, i3, r) {
  if (i3) return Y(s2, e);
  y(s2), X(s2, e, r);
}
var R2 = (s2) => !s2.vw && !s2.ck.size;
function E3(s2, e, i3, r = s2.pe) {
  const { ck: f3, proxy: n3 } = s2, o2 = s2[u2], c = s2[u2] = {
    current: e,
    previous: f3.size && r || F2(i3, n3, f3),
    o: o2,
    g: s2[t] ?? 0
  };
  return () => {
    o2 && (o2.current = b4(s2, c).current), s2[u2] = o2;
  };
}
function b4(s2, e) {
  return e.e || (s2.pe = e.current = F2(
    e.current,
    s2.proxy,
    s2.ck
  ), e.e = 1), e;
}
function A(s2) {
  return !!s2.length || /^[^(]*\([^)]*(\.\.\.|=)/.test("" + s2);
}
var L = (s2) => A(s2) || /arguments|native code|bytecode/.test("" + s2);
function O(s2, e) {
  if (!e) return;
  const i3 = s2.__fw || s2;
  for (const r of e)
    r.delete(i3), r.delete(s2);
  e.clear();
}
var ns = (s2, e, i3) => {
  const r = L(s2);
  if (r && !e.active.has(s2)) {
    const a2 = e[u2];
    a2 && R2(e) && (a2.current = w2(e.signals, e.ck, e.proxy)), e.vw = (e.vw || 0) + 1, e.po = void 0;
  }
  e.active.add(s2), e.sd.has(s2) || e.sd.set(s2, /* @__PURE__ */ new Set()), e.busy.add(s2);
  const f3 = (a2, u3, l2, d4) => {
    !u3.size && !d4 && e.globals.add(s2);
    for (const t4 of u3) a2.add(t4);
    for (const t4 of d4 || [])
      t4.add(
        t4._c ? o2 : o2.__fw
      ), l2.add(t4);
  }, n3 = (a2, u3) => {
    const l2 = o2, d4 = e.sd.get(s2) || /* @__PURE__ */ new Set(), t4 = l2.dp = /* @__PURE__ */ new Set();
    e.sd.set(s2, t4);
    const y2 = l2._fx?.size ? [...l2._fx] : null, p = e.globals.delete(s2);
    l2.__g = 0, y2 && O(o2, l2._fx);
    const g2 = u();
    g(o2);
    try {
      s2(a2, u3);
    } catch (_) {
      throw t4.clear(), O(o2, l2._fx), f3(t4, d4, l2._fx, y2), p && e.globals.add(s2), _;
    } finally {
      g(g2);
    }
    if (e.active.has(s2)) {
      if (l2.__g) {
        e.globals.add(s2);
        return;
      }
      if (!t4.size) {
        const _ = l2._fx;
        let S2 = 0;
        if (_)
          for (const k of _) k._c || (S2 = 1);
        if (!S2)
          if (!_?.size) f3(t4, d4, _, y2);
          else if (d4.size) for (const k of d4) t4.add(k);
          else A(s2) && e.globals.add(s2);
      }
    }
  }, o2 = () => {
    const a2 = o2;
    if (!e.active.has(s2)) return;
    if (e.busy.has(s2)) {
      a2.__rq = 1;
      return;
    }
    a2.__pc = 0;
    const u3 = e[t] ?? 0, l2 = e[u2], d4 = a2.__rq;
    a2.__rq = 0;
    const t4 = a2.__gen, y2 = l2 && t4 >= l2.g;
    if (!d4 && !a2.__fxn && y2) return;
    a2.__gen = u3, e.busy.add(s2);
    const p = e.pb.value, g2 = (d4 || !l2 || y2) && E3(
      e,
      R2(e) ? p : w2(e.signals, e.ck, e.proxy),
      p
    );
    try {
      let _ = b4(e, e[u2]);
      const { current: S2 } = _;
      let { previous: k } = _;
      for (; (_ = _.o) && !(t4 >= _.g); ) k = _.previous;
      n3(S2, k);
    } finally {
      g2 && g2(), e.busy.delete(s2), a2.__rq && !d4 && o2(), a2.__rq = 0, a2.__gen = e[t] ?? u3;
    }
  };
  o2.k = e, o2._j = 1, o2.__fw = () => {
    o2.__fxn = 1;
    try {
      o2();
    } finally {
      o2.__fxn = 0;
    }
  }, e.cbs.set(s2, o2), e.cbMap.set(o2, s2);
  const c = () => {
    e.active.delete(s2) && r && e.vw--, e.globals.delete(s2);
    const a2 = e.cbs.get(s2);
    if (a2) {
      e.cbMap.delete(a2);
      for (const u3 of e.signals.values()) {
        const l2 = u3[0].subscribers;
        l2 && (l2.delete(a2), l2.delete(a2.__fw));
      }
      O(
        a2,
        a2._fx
      );
    }
    e.sd.delete(s2), e.cbs.delete(s2), J(e);
  };
  if (i3?.j)
    return d(o2, e, s2, O), e.globals.add(s2), b.push(o2), b.r.push(() => e.busy.delete(s2)), c;
  let h;
  try {
    if (i3?.skipInitialCall) {
      const a2 = w2(e.signals, e.ck, e.proxy);
      e.pe = e.ck.size ? F2(a2, e.proxy, e.ck) : a2, e.globals.add(s2);
    } else {
      const a2 = e.pb.value, u3 = w2(e.signals, e.ck, e.proxy), l2 = E3(e, u3, a2, null);
      try {
        n3(
          b4(e, e[u2]).current,
          e[u2].previous
        );
      } finally {
        l2();
      }
    }
  } catch (a2) {
    h = a2;
  } finally {
    e.busy.delete(s2);
  }
  if (o2.__rq = 0, h !== void 0)
    throw c(), h;
  return c;
};
var X = (s2, e, i3) => {
  let r;
  if (s2[d3]) r = F(i3);
  else {
    const f3 = s2.pb.value, n3 = s2.signals.get(e)?.[0], o2 = R2(s2);
    let c;
    const h = n3?.();
    o2 && s2.po === f3 ? (c = f3)[e] = h : c = { ...f3, [e]: h }, n3?.__del && delete c[e];
    for (const a2 of s2.ck)
      if (!(a2 in c)) {
        const u3 = s2.signals.get(a2);
        c[a2] = u3 ? u3[0]() : s2.proxy[a2];
      }
    if (s2.pb.value = c, o2 && (s2.po = c), s2.active.size) {
      const a2 = o2 ? c : { ...c }, u3 = E3(s2, a2, f3);
      try {
        r = F(i3);
        let l2, d4;
        const t4 = (p) => {
          if (p === l2 || d4?.has(p) || !s2.active.has(p))
            return;
          l2 ? (d4 || (d4 = /* @__PURE__ */ new Set())).add(p) : l2 = p;
          const g2 = s2.cbs.get(p);
          try {
            g2 ? g2() : typeof p == "function" && p(a2, f3);
          } catch (_) {
            r ?? (r = _);
          }
        };
        s2.sd.forEach((p, g2) => {
          p.has(e) && t4(g2);
        }), s2.globals.forEach(t4);
        const y2 = C();
        r ?? (r = y2);
      } finally {
        u3();
      }
    } else {
      r = F(i3);
      const a2 = C();
      r ?? (r = a2);
    }
  }
  if (r !== void 0) throw r;
};
function Y(s2, e) {
  if (!s2.active.size) return;
  const i3 = (r) => {
    const f3 = s2.cbs.get(r);
    f3 && j(f3, s2);
  };
  s2.sd.forEach((r, f3) => {
    r.has(e) && i3(f3);
  }), s2.globals.forEach(i3);
}
var w2 = (s2, e, i3) => {
  const r = {};
  for (const [f3, n3] of s2)
    n3[0].__del || (r[f3] = n3[0]());
  for (const f3 of e)
    Object.hasOwn(r, f3) || (r[f3] = i3[f3]);
  return r;
};
var F2 = (s2, e, i3) => {
  if (!i3.size || !s2 || typeof s2 != "object") return s2;
  const r = u();
  r && g(null);
  try {
    const f3 = { ...s2 };
    for (const n3 of i3) {
      const o2 = s2[n3];
      if (a(o2))
        try {
          f3[n3] = o2(e);
        } catch {
          f3[n3] = o2;
        }
    }
    return f3;
  } catch {
    return s2;
  } finally {
    r && g(r);
  }
};
var ls = (s2, e, i3) => {
  const { signals: r, ck: f3, proxy: n3, pb: o2 } = e, c = w2(r, f3, n3), h = /* @__PURE__ */ new Set(), a2 = v(() => {
    for (const [t4, y2] of Object.entries(s2 || {})) {
      if (f3.has(t4) && !a(y2))
        continue;
      const p = V(y2);
      e[d3] ? n3[t4] = p : W(e, i3, t4, p) && h.add(t4);
    }
  });
  if (!h.size) return null;
  y(e);
  const u3 = w2(r, f3, n3);
  o2.value = { ...u3 };
  const l2 = E3(e, u3, c);
  let d4;
  try {
    d4 = F(a2);
    const t4 = /* @__PURE__ */ new Set(), y2 = (g2) => {
      if (!(!e.active.has(g2) || t4.has(g2))) {
        t4.add(g2);
        try {
          e.cbs.get(g2)?.();
        } catch (_) {
          d4 ?? (d4 = _);
        }
      }
    };
    e.sd.forEach((g2, _) => {
      for (const S2 of h)
        if (g2.has(S2)) return y2(_);
    }), e.globals.forEach(y2);
    const p = C();
    d4 ?? (d4 = p);
  } finally {
    l2();
  }
  if (d4 !== void 0) throw d4;
  return { changedKeys: h, prevState: c, currentState: u3 };
};
function ts(s2, e, i3) {
  for (const r of Object.keys(s2))
    if (Object.getOwnPropertyDescriptor(s2, r)?.get)
      i3.add(r), e.set(r, P(void 0));
    else {
      const n3 = s2[r];
      a(n3) && i3.add(r), e.set(r, P(n3));
    }
}

// jods@4.5.0/dist/batch-hook-rYazj4uJ.js
var n2 = /* @__PURE__ */ Symbol.for("jods.bh");
var t3 = (globalThis[n2] ?? (globalThis[n2] = { batchStack: [] })).batchStack;
function o(a2) {
  for (let c = t3.length; c--; )
    if (t3[c].sx.pc.sc === a2) return true;
  return false;
}
function i2(a2, c, s2) {
  for (let e = t3.length; e--; )
    if (t3[e].sx.pc.sc === a2)
      return void t3[e].changes.set(c, s2);
}

// jods@4.5.0/dist/index-Dj-6B0Nw.js
function Se(t4, o2, f3, y2) {
  if (typeof f3 == "symbol")
    return Reflect.get(o2, f3, y2);
  const { signals: g2, ck: a2, inst: s2, sc: n3 } = t4, e = f3, r = u();
  if (a2.has(e)) {
    const l2 = o2[e];
    if (a(l2)) {
      if (r && !H(n3, r, e)) {
        const u3 = g2.get(e);
        u3[0].subscribers._c = 1, K(u3, r);
      }
      return l2(s2);
    }
    return l2;
  }
  if (e === "getState")
    return () => {
      const l2 = u();
      return l2 && (l2.__g = l2.rec = 1, n3.cbMap.get(l2) === l2 && n3.globals.add(l2), l2._j || fs(n3)), w2(g2, a2, s2);
    };
  if (e === "subscribe")
    return (l2, u3) => ns(l2, n3, u3);
  if (e === "setState")
    return (l2) => ls(l2, n3, o2);
  if (e === "toJSON")
    return () => JSON.parse(JSON.stringify(s2.getState()));
  const i3 = g2.get(e);
  if (!i3)
    return e in o2 ? V(o2[e]) : as(n3, e);
  const b5 = i3[0]();
  return a(b5) ? (r && H(n3, r, e), b5(s2)) : (r && !r.__m && !H(n3, r, e) && K(i3, r), b5 === null || typeof b5 != "object" ? b5 : t4.seenProxy(b5, e) || t4.makeReactive(b5, () => {
    const l2 = g2.get(e);
    l2 && l2[1](l2[0](), 1);
  }, e));
}
function we(t4, o2, f3, y2, g2) {
  const { ck: a2, inst: s2, sc: n3 } = t4, e = String(f3), r = V(y2), i3 = o(n3);
  if (a2.has(e) && !a(y2)) {
    const u3 = Reflect.get(o2, f3, g2);
    return typeof u3?.set != "function" ? false : (i3 ? i2(n3, e, r) : os(n3, e, false, /* @__PURE__ */ new Set([() => u3.set.call(s2, r)])), true);
  }
  let b5 = false;
  const l2 = v(() => {
    b5 = W(n3, o2, e, r);
  });
  return b5 && os(n3, e, i3, l2), true;
}
function pe(t4, o2, f3) {
  const { signals: y2, ck: g2, sc: a2 } = t4, s2 = String(f3), n3 = y2.get(s2), e = n3?.[0], r = Reflect.deleteProperty(o2, f3);
  if (!r || !n3 || e.__del) return r;
  g2.delete(s2);
  const i3 = v(() => {
    n3[1](void 0, 1), e.__del = [s2], e.subscribers.forEach((b5) => b5.tk?.add(e)), Q(a2.ks);
  });
  return os(a2, s2, o(a2), i3), e.__del && J(a2, e.__del), true;
}
function ke(t4, o2, f3) {
  const { signals: y2, ck: g2 } = t4, a2 = String(f3);
  if (typeof f3 == "string" && as(t4.sc, a2), g2.has(a2) || Reflect.has(o2, f3)) return true;
  const s2 = y2.get(a2);
  return !!s2 && !s2[0].__del;
}
function Oe(t4, o2) {
  const { signals: f3, ck: y2 } = t4;
  fs(t4.sc);
  const g2 = new Set(y2);
  for (const [a2, s2] of f3)
    s2[0].__del || g2.add(a2);
  for (const a2 of Reflect.ownKeys(o2)) g2.add(a2);
  return [...g2];
}
function ve(t4, o2, f3) {
  const { signals: y2, ck: g2, inst: a2 } = t4, s2 = String(f3);
  fs(t4.sc);
  const n3 = y2.get(s2);
  if (n3 && !n3[0].__del) {
    const e = n3[0]();
    return {
      configurable: true,
      enumerable: true,
      writable: true,
      value: t4.makeReactive(e, () => n3[1](n3[0](), 1), s2)
    };
  }
  if (g2.has(s2)) {
    const e = Reflect.get(o2, f3);
    if (a(e))
      return {
        configurable: true,
        enumerable: true,
        get: () => e.call(a2),
        set: typeof e.set == "function" ? (r) => e.set.call(a2, r) : void 0
      };
  }
  return Reflect.getOwnPropertyDescriptor(o2, f3);
}
var E4 = /* @__PURE__ */ Symbol();
var B = (t4, o2) => ({ k: t4, u: o2, r: o2 ? o2.r : t4 });
var $ = (t4) => t4 ? (t4.u ? $(t4.u) + "." : "") + t4.k : "";
function Pe(t4) {
  const o2 = /* @__PURE__ */ new WeakMap();
  function f3(s2, n3) {
    const e = t4.signals.get(s2)?.[0]?.subscribers;
    if (e)
      for (const b5 of e) b5.__g && b5();
    const r = t4.sc, i3 = r[E2];
    r[E2] = i3 && i3 !== s2 ? true : s2, os(r, s2, o(r), n3);
  }
  function y2(s2, n3, e) {
    const r = o2.get(s2);
    if (!r) return;
    const i3 = r.p;
    return (!i3 || i3.k !== n3 || i3.u !== e) && (r.p = B(n3, e)), r.x;
  }
  function g2(s2, n3, e, r) {
    const i3 = V(s2);
    if (typeof i3 != "object" || !i3) return i3;
    const b5 = e ? y2(i3, e, r) : o2.get(i3)?.x;
    if (b5) return b5;
    if (!rs(i3) && !Array.isArray(i3)) return i3;
    const l2 = {
      x: void 0,
      p: e ? B(e, r) : void 0
    };
    let u3;
    const S2 = () => {
      const c = u();
      if (!c?._j || c.k !== t4.sc && !t4.sc.cbMap.has(c))
        return c;
    }, _ = (c, d4, w4) => {
      let m3 = (u3 || (u3 = /* @__PURE__ */ new Map())).get(c);
      return m3 || u3.set(c, m3 = P(d4, t4.sc)), K(m3, w4);
    };
    let v2;
    const C2 = () => {
      const c = S2();
      !c || c === v2 || (_(E4, 0, c), c.__m && (v2 = c));
    }, ee = {
      get(c, d4, w4) {
        if (d4 === "__raw" || d4 === "__isProxy")
          return d4 === "__raw" ? c : true;
        const m3 = c[d4];
        if (typeof m3 == "function" && Array.isArray(c) && is.includes(d4))
          return function(...P3) {
            const j3 = P3.map(V);
            t4.sc.bd?.();
            const I = m3.apply(c, j3), D2 = l2.p, A2 = v(() => {
              if (u3)
                for (const [T2, K2] of u3)
                  typeof T2 != "symbol" && K2[1](T2 === "length" ? c.length : c[T2]);
              Q(u3?.get(E4)), D2?.u || n3?.();
            });
            return f3(D2.r, A2), I;
          };
        const k = S2(), h = k ? _(d4, V(m3), k) : V(m3);
        if (typeof h != "object" || !h)
          return a(h) ? h.call(t4.inst) : h;
        const R3 = String(d4);
        return y2(h, R3, l2.p) || g2(
          h,
          () => {
            const P3 = u3?.get(d4);
            P3 ? P3[1](c[d4], 1) : n3?.();
          },
          R3,
          l2.p
        );
      },
      set(c, d4, w4, m3) {
        const k = String(d4);
        a(w4) && t4.inst && s(
          t4.inst,
          $(B(k, l2.p)),
          w4
        );
        const h = V(w4), R3 = u3?.get(d4), P3 = c[d4], j3 = Array.isArray(c), I = j3 ? c.length : 0, D2 = !Object.hasOwn(c, d4);
        t4.sc.bd?.(), Reflect.set(c, d4, h);
        const A2 = j3 && c.length !== I;
        if (D2 || A2 || !Object.is(P3, h)) {
          const T2 = () => {
            if (j3 && d4 === "length") {
              R3?.[1](c.length);
              for (const [K2, te] of u3)
                K2 !== "length" && !(K2 in c) && te[1](void 0);
            } else
              R3?.[1](h), j3 && u3.get("length")?.[1](c.length);
            (D2 || A2) && Q(u3.get(E4));
          };
          f3(
            l2.p.r,
            u3 && v(T2)
          );
        }
        return true;
      },
      deleteProperty(c, d4) {
        const w4 = Object.hasOwn(c, d4);
        if (t4.sc.bd?.(), !Reflect.deleteProperty(c, d4)) return false;
        if (w4) {
          const m3 = u3 && v(() => {
            const k = u3.get(d4);
            k && (u3.delete(d4), k[1](void 0, 1)), Q(u3.get(E4));
          });
          f3(l2.p.r, m3);
        }
        return true;
      },
      has(c, d4) {
        return d4 === "__raw" || d4 === "__isProxy" ? true : (C2(), d4 in c);
      },
      ownKeys(c) {
        return C2(), Reflect.ownKeys(c);
      },
      getOwnPropertyDescriptor(c, d4) {
        return C2(), Reflect.getOwnPropertyDescriptor(c, d4);
      }
    };
    return o2.set(i3, l2), l2.x = new Proxy(i3, ee);
  }
  const a2 = {
    ...t4,
    seenProxy: y2,
    makeReactive: g2,
    inst: t4.inst || {}
  };
  return {
    get: (s2, n3, e) => (a2.inst = e, Se(a2, s2, n3, e)),
    set: (s2, n3, e, r) => (a2.inst = r, we(a2, s2, n3, e, r)),
    deleteProperty: (s2, n3) => pe(a2, s2, n3),
    has: (s2, n3) => ke(a2, s2, n3),
    ownKeys: (s2) => Oe(a2, s2),
    getOwnPropertyDescriptor: (s2, n3) => ve(a2, s2, n3)
  };
}
function je(t4) {
  const o2 = /* @__PURE__ */ new Map(), f3 = /* @__PURE__ */ new Set();
  ts(t4, o2, f3);
  const y2 = /* @__PURE__ */ new Map(), g2 = /* @__PURE__ */ new Set(), a2 = /* @__PURE__ */ new Set(), s2 = /* @__PURE__ */ new Map(), n3 = /* @__PURE__ */ new Map(), e = /* @__PURE__ */ new Set(), r = { value: {} };
  let i3;
  const b5 = {
    signals: o2,
    ck: f3,
    sd: y2,
    pb: r,
    inst: null,
    // inst: storeInstance
    sc: null
  }, l2 = {
    signals: o2,
    ck: f3,
    proxy: null,
    pb: r,
    ow: E3,
    sd: y2,
    globals: g2,
    busy: a2,
    cbs: s2,
    cbMap: n3,
    active: e
  };
  b5.sc = l2;
  for (const v2 of o2.values()) v2[0].sc = l2;
  const u3 = Pe(b5), S2 = { ...t4 };
  i3 = new Proxy(S2, u3), b5.inst = i3, l2.proxy = i3;
  const _ = {};
  for (const [v2, C2] of o2)
    _[v2] = C2[0]();
  return r.value = _, Object.defineProperty(S2, m2, { value: l2 }), i3;
}
function Ie(t4) {
  return je(t4);
}
var F3 = /* @__PURE__ */ Symbol();
var J2 = 0;
function Re(t4) {
  let o2, f3 = true, y2, g2;
  const a2 = /* @__PURE__ */ new Set();
  a2._c = 1;
  const s2 = () => {
    if (!(J2 && f3)) {
      J2++;
      try {
        if (f3 = true, !a2.size) return;
        const r = m();
        for (const i3 of [...a2]) {
          if (i3._j) {
            r ? j(i3) : w(i3);
            continue;
          }
          if (r && !i3.__m) {
            j(i3);
            continue;
          }
          try {
            i3();
          } catch {
          }
        }
      } finally {
        J2--;
      }
    }
  };
  s2.__m = 1;
  const n3 = s2.tk = /* @__PURE__ */ new Set();
  s2.cs = a2;
  const e = function(r) {
    const i3 = this !== void 0 && this !== globalThis ? this : r || g2;
    i3 !== y2 && (i3 && typeof i3 == "object" && (g2 = i3), f3 = true, y2 = i3);
    const b5 = u();
    if (b5 && (a2.add(b5), b5._j)) {
      const u3 = b5;
      (u3._fx || (u3._fx = /* @__PURE__ */ new Set())).add(a2);
    }
    if (!f3)
      return o2;
    let l2 = 0;
    for (; f3 && l2 < 5; ) {
      l2++, f3 = false, s2.__g = 0;
      const u3 = [...n3];
      n3.clear();
      let S2 = 0;
      g(s2);
      try {
        o2 = t4.call(i3), S2 = 1;
      } finally {
        g(b5);
        for (const _ of u3)
          S2 ? _.__del && !n3.has(_) && (_.subscribers.delete(s2), J(_.sc, _.__del)) : n3.add(_);
      }
    }
    return o2;
  };
  return e.subscribers = a2, e.markDirty = s2, e.fn = t4, Object.defineProperty(e, F3, {
    get: () => f3,
    set: (r) => {
      f3 = r;
    },
    enumerable: false,
    configurable: true
  }), Object.defineProperty(e, f2, {
    value: true,
    writable: false,
    enumerable: false,
    configurable: false
  }), e;
}

// jods@4.5.0/dist/batch.js
function w3(t4) {
  const o2 = t4?.[m2];
  if (!o2?.signals)
    throw new TypeError("batch expects a jods store root");
  return {
    pc: {
      signals: o2.signals,
      ck: o2.ck,
      // ck: definedComputedKeys
      sd: o2.sd,
      // sd: subscriberDeps
      pb: o2.pb,
      // pb: previousStateContainer
      inst: o2.proxy,
      // inst: storeInstance
      sc: o2
    },
    proxy: o2.proxy ?? t4
  };
}
function T(t4, o2) {
  if (!t4 || typeof t4 != "object") return t4;
  if (o2?.has(t4)) return o2.get(t4);
  const e = Array.isArray(t4);
  if (!e && !rs(t4)) return t4;
  o2 || (o2 = /* @__PURE__ */ new WeakMap());
  const c = e ? [] : /* @__PURE__ */ Object.create(null);
  o2.set(t4, c);
  for (const r of Reflect.ownKeys(t4)) {
    const i3 = Object.getOwnPropertyDescriptor(t4, r);
    i3.get || (c[r] = T(i3.value, o2));
  }
  return Object.setPrototypeOf(c, Object.getPrototypeOf(t4));
}
function j2(t4, o2, e) {
  const c = t4.bk || (t4.bk = /* @__PURE__ */ new Set()), r = () => {
    i3(), o2[e] = T(o2[e]);
  }, i3 = () => {
    const a2 = c.delete(r);
    return c.size || (t4.bd = void 0), a2;
  };
  return c.add(r), t4.bd = () => c.forEach((a2) => a2()), i3;
}
function l(t4) {
  for (let o2 = t3.length; o2--; )
    if (t3[o2].sx.pc.sc === t4) return t3[o2];
}
function P2(t4) {
  N(t4), D(), t4[d3] = true, t4.bq.u = j2(t4, t4.pb, "value");
}
function B2(t4) {
  l(t4.pc.sc) || P2(t4.pc.sc);
  const o2 = { changes: /* @__PURE__ */ new Map(), sx: t4 };
  return t3.push(o2), o2;
}
function S(t4, o2) {
  const { sc: e, signals: c, ck: r, pb: i3 } = t4.sx.pc, a2 = !o2 && l(e);
  if (a2) {
    t4.changes.forEach((p, u3) => a2.changes.set(u3, p));
    return;
  }
  let s2;
  const g2 = (p) => {
    try {
      p();
    } catch (u3) {
      s2 ?? (s2 = u3);
    }
  };
  if (t4.changes.size) {
    t3.push(t4);
    for (const [p, u3] of t4.changes) {
      const x = c.get(p)?.[0]();
      typeof x?.set == "function" && (g2(() => x.set.call(e.proxy, u3)), Y(e, p));
    }
    t3.splice(t3.lastIndexOf(t4), 1);
  }
  e[d3] = false, y(e), b3(e.proxy, r);
  const f3 = e.bq, y2 = f3.u();
  E(), R(e), l(e) && P2(e);
  const d4 = i3.value, h = w2(c, r, e.proxy);
  i3.value = h;
  const Q2 = e.ow(e, h, d4), O2 = (y2 || r.size) && j2(e, e[u2], "previous");
  try {
    const p = F(f3.p);
    s2 ?? (s2 = p);
    for (const x of e.globals) {
      const k = e.cbs.get(x);
      k && w(k);
    }
    const u3 = C();
    s2 ?? (s2 = u3);
  } finally {
    O2 && O2(), Q2();
  }
  if (s2 !== void 0) throw s2;
}
function H2(t4, o2) {
  const e = w3(t4), { sc: c } = e.pc, r = !l(c), i3 = c[d3], a2 = t3.length, s2 = B2(e);
  let g2, f3;
  try {
    g2 = o2(), r || b3(e.proxy, e.pc.ck);
  } catch (d4) {
    f3 = d4;
    for (let h = t3.length; --h > a2; )
      t3[h].sx.pc.sc === c && t3.splice(h, 1);
  }
  const y2 = t3.lastIndexOf(s2);
  if (y2 >= 0) {
    t3.splice(y2, 1);
    try {
      S(s2, r);
    } catch (d4) {
      f3 ?? (f3 = d4);
    }
  }
  if (r && !l(c) && (c[d3] = i3), f3 !== void 0) throw f3;
  return g2;
}
function J3(t4) {
  const o2 = w3(t4), { sc: e } = o2.pc;
  l(e) || (e[i] = e[d3]), B2(o2);
}
function L2() {
  if (!t3.length) return;
  const t4 = t3.pop(), o2 = t4.sx, { sc: e } = o2.pc;
  if (l(e)) return S(t4);
  try {
    S(t4);
  } finally {
    e[i] !== void 0 && (e[d3] = e[i], delete e[i]);
  }
}
export {
  H2 as batch,
  J3 as beginBatch,
  L2 as commitBatch,
  Re as computed,
  Ie as store
};
