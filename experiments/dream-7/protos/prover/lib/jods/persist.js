import "./debug-gdDTw-7m.js";
import { o as ut, j as at } from "./on-update-DqinqWwS.js";
import { untracked as lt, bare as A, isComputed as B } from "./engine.js";
const Y = Symbol("jods.neverPersist"), G = Symbol("jods.alwaysPersist"), dt = /^(\*|\d+)$/;
function K(t, n, e = 0, r = 0) {
  if (e === t.length) return 1;
  if (r === n.length) return -1;
  const i = t[e];
  return typeof n[r] == "number" ? K(t, n, dt.test(i) ? e + 1 : e, r + 1) : i === n[r] || i === "*" ? K(t, n, e + 1, r + 1) : 0;
}
const Q = (t, n, e) => t === e || e.startsWith(t + ".") ? 1 : t.includes(".") ? K(t.replace(/(\.\*)+$/, "").split("."), n) : 0, yt = (t, n, e, r) => Array.isArray(t) && t.some((i) => i === n || Q(i, e, r) > 0), ht = (t, n, e, r) => t.some((i) => {
  const s = Q(i, n, e);
  return (
    // A plain value has nothing below it to keep
    s < 0 && (r == null || typeof r == "object") || s > 0 && (i === e || !t.some((c) => c.startsWith(i + ".")))
  );
});
function mt(t, n, e = [], r = {}, i) {
  const s = [...e, t], c = e.filter((u) => typeof u == "string"), o = [...c, t].join("."), f = (u) => yt(u, t, s, o);
  return f(i?.[Y]) ? !1 : f(i?.[G]) ? !0 : f(r.sensitiveKeys) || r.allowList?.length && !ht(r.allowList, s, o, n) || f(r.denyList) ? !1 : r.persistenceFilter ? r.persistenceFilter(t, n, c) : !0;
}
function D(t, n, e) {
  return !n.sensitiveKeys?.length && !n.allowList?.length && !n.denyList?.length && !n.persistenceFilter && (!e || !(Y in e) && !(G in e)) ? t : Z(t, [], n, e);
}
function X(t, n, e, r) {
  return Array.isArray(t) ? t.map(
    (i, s) => X(i, [...n, s], e, r)
  ) : t && typeof t == "object" ? Z(t, n, e, r) : t;
}
function Z(t, n, e, r) {
  const i = {};
  for (const s in t)
    mt(s, t[s], n, e, r) && (i[s] = X(t[s], [...n, s], e, r));
  return i;
}
const T = (t) => {
  if (!t || typeof t != "object") return !1;
  const n = Object.getPrototypeOf(t);
  return n === Object.prototype || n === null;
}, H = /* @__PURE__ */ Symbol.for("jods.persist.meta"), M = globalThis[H] ?? (globalThis[H] = /* @__PURE__ */ new WeakMap());
function bt(t, n) {
  console.error(`[jods/persist] could not ${n}:`, t);
}
function _(t) {
  return /^(Symbol\(|__proto__$|constructor$|prototype$)/.test(t);
}
function R(t, n) {
  return B(A(t)?.[n]);
}
function L(t, n = /* @__PURE__ */ new WeakSet(), e) {
  if (B(t)) return !0;
  const r = A(t);
  if (!r || typeof r != "object" || n.has(r)) return !1;
  let i = e?.get(r);
  return i === void 0 && (n.add(r), i = Object.values(r).some((s) => L(s, n, e)), e?.set(r, i)), i;
}
const x = (t) => L(t), gt = (t, n) => L(t, void 0, n);
function pt(t) {
  if (typeof structuredClone != "function") return t;
  try {
    return structuredClone(t);
  } catch {
    return t;
  }
}
function tt(t, n = /* @__PURE__ */ new Map()) {
  const e = A(t);
  if (!Array.isArray(e) && !T(e)) return t;
  if (n.has(e)) return n.get(e);
  const r = Array.isArray(e) ? [] : {};
  n.set(e, r);
  for (const i of Object.keys(e))
    !_(i) && !R(e, i) && (r[i] = tt(t[i], n));
  return r;
}
const jt = (t) => at(x(t) ? tt(t) : t);
function F(t, n) {
  const e = [];
  if (t.forEach((r, i) => {
    try {
      n(r, i);
    } catch (s) {
      e.push(s);
    }
  }), e.length) throw e[0];
}
function et(t, n, e, r, i) {
  const s = t[n];
  if (r && (Array.isArray(e) ? Array.isArray(s) : T(e) && !Array.isArray(s)) && gt(s, r))
    if (Array.isArray(e))
      F(e, (c, o) => et(s, o, c, r, !0)), s.length > e.length && (s.length = e.length);
    else {
      if (i) {
        const c = A(s);
        for (const o in c)
          !(o in e) && typeof c[o] != "function" && // a method is never saved
          !L(c[o]) && delete s[o];
      }
      nt(s, e, r, void 0, i);
    }
  else t[n] = e;
}
function nt(t, n, e, r, i) {
  F(Object.keys(n), (s) => {
    !_(s) && !r?.(s) && !(e && R(t, s)) && et(t, s, n[s], e, i);
  });
}
function St(t, n, e, r) {
  if (!t || typeof t != "object") return;
  const i = n.some(x) ? /* @__PURE__ */ new WeakMap() : void 0;
  F(
    n,
    (s) => nt(
      s,
      t,
      i,
      (c) => c === "version" && (e || !n.some((o) => c in o)) || n.length > 1 && n.find((o) => c in o) !== s,
      r
    )
  );
}
function Pt(t, n) {
  return t.map(
    (e) => ut(e, () => {
      n(lt(() => st(t)));
    })
  );
}
function p(t, n) {
  if (Object.is(t, n)) return !0;
  if (!t || !n || typeof t != "object" || typeof n != "object") return !1;
  const e = Object.keys(t);
  return e.length === Object.keys(n).length && e.every((r) => r in n && p(t[r], n[r]));
}
const rt = (t) => Object.fromEntries(
  t.flatMap((n) => Object.keys(n).flatMap((e) => R(n, e) ? [] : [[e, n[e]]]))
);
function At(t) {
  const n = /* @__PURE__ */ new WeakSet(), e = (r) => {
    r = A(r), !(n.has(r) || !(Array.isArray(r) || T(r))) && (n.add(r), Object.values(r).forEach(e));
  };
  return e(rt(t)), n;
}
function vt({ before: t, now: n, lists: e }, r, i) {
  const s = (c, o, f, u) => {
    if (p(c, o)) return f;
    if (u = A(u), p(c, f)) return u;
    if (Array.isArray(o) && Array.isArray(f))
      return Array.isArray(c) && (!e || e.has(u)) && p(c, o.slice(0, c.length)) ? f.concat(u.slice(c.length)) : f;
    if (![c, f, u].every(T)) return u;
    const h = { ...f };
    for (const d of Object.keys({ ...c, ...o }))
      d in o ? (d in f || !p(c[d], o[d])) && (h[d] = s(c[d], o[d], f[d], u[d])) : delete h[d];
    return h;
  };
  return s(t, n, r, rt(i));
}
function st(t) {
  const n = t.map(jt);
  return n[1] ? Object.assign({}, ...n) : n[0];
}
function wt(t, n, e, r, i) {
  let s, c = null;
  const o = e.debounceMs ?? e.throttleMs ?? 100, f = e.serialize ?? JSON.stringify, u = (l) => {
    const w = i.slice().reverse();
    l = i[1] ? Object.assign(
      {},
      ...Object.keys(l).map(
        (m) => D(
          { [m]: l[m] },
          e,
          w.find((I) => m in I)
        )
      )
    ) : D(l, e, i[0]), e.partial && (l = e.partial(l)), l = { ...l };
    for (const m in l)
      _(m) && delete l[m];
    return e.version !== void 0 && (l.version = e.version), l;
  }, h = () => document.hidden && v(), d = (l) => {
    globalThis[l]?.("pagehide", v), globalThis[l]?.("visibilitychange", h);
  }, v = () => {
    if (clearTimeout(s), s = void 0, d("removeEventListener"), !c) return;
    const l = c;
    c = null;
    try {
      t.setItem(n, f(u(l)));
    } catch (w) {
      r(w, "save");
    }
  }, j = (l) => {
    c = l, !(s && e.throttleMs === o) && (clearTimeout(s), s = setTimeout(v, o), d("addEventListener"));
  };
  return j.flush = v, j;
}
function It(t, n, e) {
  for (const r of t)
    M.set(r, {
      key: n,
      storage: e
    });
}
function Et(t) {
  for (const n of t)
    M.delete(n);
}
function Ft(t) {
  return typeof t != "function" && typeof t?.getItem == "function" && typeof t.setItem == "function";
}
function Ut(t) {
  return M.has(t);
}
function $t(t) {
  return M.get(t);
}
function kt(t, n, e, r, i, s) {
  if (!t) return !0;
  const c = (o) => {
    let f = (e.deserialize ?? JSON.parse)(o);
    return e.migrate && e.version !== void 0 && f.version !== e.version && (f = e.migrate(f)), pt(f);
  };
  try {
    let o = c(t);
    if (e.validate) {
      const u = e.validate(o);
      if (!(typeof u == "boolean" ? u : u.valid))
        throw Error(
          u.message || "Validation failed"
        );
    }
    const f = s && c(s);
    for (const u in f)
      u in o ? p(f[u], o[u]) && delete o[u] : n.forEach((h) => delete h[u]);
    return St(
      i ? vt(i, o, n) : o,
      n,
      e.version !== void 0,
      f
    ), !0;
  } catch (o) {
    return r(o, "load"), !1;
  }
}
const J = /* @__PURE__ */ new WeakMap();
function U(t, n) {
  let e = J.get(t);
  e || J.set(t, e = /* @__PURE__ */ new Map());
  let r = e.get(n);
  return r || e.set(n, r = {}), r;
}
const it = (t, n) => {
  const { busy: e } = U(t, n);
  return e?.then(() => it(t, n));
}, Ot = 3e4;
function ct(t, n) {
  const e = () => {
    const { next: r } = t;
    t.busy = t.next = void 0, r && ot(t, r);
  };
  t.busy = new Promise((r) => {
    const i = setTimeout(r, Ot), s = () => r(clearTimeout(i));
    n.then(s, s);
  }).then(e);
}
function ot(t, n) {
  const e = n();
  e instanceof Promise && ct(t, e);
}
function Tt(t, n, e) {
  const r = U(t, n);
  r.busy ? r.next = e : ot(r, e);
}
function Mt(t) {
  const n = new WeakRef(t), e = (r) => r.persisted && n.deref()?.();
  return globalThis.addEventListener?.("pageshow", e), () => globalThis.removeEventListener?.("pageshow", e);
}
function k(t, n) {
  return t instanceof Promise ? t.then(n) : n(t);
}
const E = (t) => t + ".backup";
function Lt(t, n) {
  return k(t.getItem(n), (e) => {
    if (e)
      return k(t.getItem(E(n)), (r) => {
        if (!r) return t.setItem(E(n), e);
      });
  });
}
const O = (t, n) => t.removeItem ? t.removeItem(n) : t.setItem(n, "");
function Wt(t, n = "jods") {
  const e = U(t, n);
  if (e.busy)
    return e.next = void 0, e.busy.then(() => Wt(t, n));
  const r = O(t, n), i = (f) => {
    if (f) return O(t, E(n));
  }, s = () => {
    try {
      const f = O(t, E(n));
      return f instanceof Promise ? f.catch(() => {
      }) : f;
    } catch {
    }
  };
  let c;
  try {
    c = t.getItem(E(n));
  } catch {
  }
  const o = c === void 0 ? s() : c instanceof Promise ? c.then(i, s) : i(c);
  if (r instanceof Promise || o instanceof Promise) {
    const f = Promise.all([r, o]).then(() => {
    });
    return ct(e, f), f;
  }
}
function Nt(t, n = "jods") {
  return k(t.getItem(n), (e) => {
    try {
      return e ? JSON.parse(e) : null;
    } catch {
      return null;
    }
  });
}
function Vt(t) {
  const n = "jods-test-" + Math.random().toString(36).slice(2, 9);
  try {
    const e = k(t.setItem(n, "test"), () => {
      try {
        O(t, n);
      } catch {
      }
      return !0;
    });
    return e instanceof Promise ? e.catch(() => !1) : e;
  } catch {
    return !1;
  }
}
const q = /* @__PURE__ */ new WeakMap();
function zt(t, n, e = {}) {
  const r = e.key ?? "jods", i = /* @__PURE__ */ new Set(), s = e.onError ?? ((a, y) => {
    i.has(y) || bt(a, y), i.add(y);
  }), c = Array.isArray(n) ? n : [n];
  if (typeof t == "string" || t?.subscribe && !t.getItem || !c.every((a) => a?.subscribe) || typeof e == "string")
    throw TypeError(
      "Use persist(storage, store, { key }). jods/persist/local takes (store, key)"
    );
  It(c, r, t);
  let o = !1, f = c.every((a) => {
    const y = q.get(a);
    return y?.key === r && y.storage === t;
  }), u, h, d;
  const j = wt(
    {
      setItem(a, y) {
        const b = y === u;
        if (u = void 0, b) return;
        const S = m(), C = () => (o = !1, k(t.setItem(a, y), () => {
          h = y, d = S;
        })), V = (P) => s(P, "save");
        Tt(t, a, () => {
          try {
            const P = o ? Lt(t, a) : void 0, z = P instanceof Promise ? P.then(C, f ? C : void 0) : C();
            if (z instanceof Promise) return z.catch(V);
          } catch (P) {
            V(P);
          }
        });
      }
    },
    r,
    e,
    s,
    c
  );
  let l = [];
  const w = () => {
    j.flush(), l.forEach((a) => a()), l = [], Et(c);
  }, m = () => {
    try {
      return st(c);
    } catch {
      return;
    }
  };
  let I;
  const $ = (a, y) => {
    const b = d && m(), S = b && !p(d, b) && { before: d, now: b, lists: I };
    return a && (o = !kt(a, c, e, s, S, y)), u = h === y ? a : null, h = a, d = m(), I = void 0, S;
  }, ft = async (a = !o && h) => {
    try {
      const y = await t.getItem(r);
      y && y !== a && l[0] && $(y, a);
    } catch (y) {
      s(y, "load");
    }
  }, W = (a) => {
    const y = $(a);
    if (f && (f = !a), o || c.forEach((b) => q.set(b, { key: r, storage: t })), !e.loadOnlyMode) {
      let b = !0;
      l = Pt(c, (S) => {
        (!b || y || a && !o) && j(S);
      }), b = !1, globalThis.WeakRef && l.push(Mt(j.look = ft));
    }
    return w;
  }, N = (a) => (o = !0, s(a, "load"), W(null));
  let g;
  try {
    g = t.getItem(r);
    const a = g instanceof Promise && it(t, r);
    a && (g.catch(() => {
    }), g = a.then(() => t.getItem(r)));
  } catch (a) {
    return N(a);
  }
  return g instanceof Promise ? (d = m(), d && (I = At(c)), g.then(W, N)) : W(g);
}
export {
  G as ALWAYS_PERSIST,
  Y as NEVER_PERSIST,
  Wt as clearPersisted,
  bt as defaultErrorHandler,
  $t as getPersistMeta,
  Nt as getPersisted,
  Vt as isPersistAvailable,
  Ft as isPersistStorage,
  Ut as isPersisted,
  zt as persist
};
//# sourceMappingURL=persist.js.map
