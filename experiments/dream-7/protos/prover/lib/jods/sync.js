import { i as m, d as je } from "./walk-DnVhFm8c.js";
import { j as he, o as ke } from "./on-update-DqinqWwS.js";
import { isComputed as ye, bare as Z } from "./engine.js";
import "./debug-gdDTw-7m.js";
var p = /* @__PURE__ */ ((e) => (e.DISCONNECTED = "disconnected", e.CONNECTING = "connecting", e.CONNECTED = "connected", e.ERROR = "error", e))(p || {});
function F(e) {
  if (!j(e)) return !1;
  const n = Object.getPrototypeOf(e);
  return n === Object.prototype || n === null;
}
const N = (e, n) => ye(Z(e)?.[n]), Q = (e, n) => Z(e)?.[n];
function $(e, n = /* @__PURE__ */ new WeakSet(), t) {
  if (ye(e)) return !0;
  if (!e || typeof e != "object") return !1;
  const r = Z(e);
  if (n.has(r)) return !1;
  const s = t?.get(r);
  if (s !== void 0) return s;
  n.add(r);
  const c = Object.values(r).some((i) => $(i, n, t));
  return t?.set(r, c), c;
}
const j = (e) => m(e) && !Array.isArray(e), J = [
  "__circular",
  "__removed",
  "__added",
  "__new",
  "__old"
], L = (e) => j(e) ? J.find((n) => n in e) : void 0;
function me(e, n) {
  if (!m(e)) return !1;
  for (const t in n) {
    if (N(e, t)) return !0;
    const r = Q(e, t), s = n[t];
    if (m(s) && m(r) && (Array.isArray(s) || L(s) ? $(r) : me(r, s)))
      return !0;
  }
  return !1;
}
function T(e, n) {
  if (Array.isArray(e)) return e.map((r, s) => T(r, Q(n, String(s))));
  if (!F(e)) return e;
  const t = {};
  for (const r of Object.keys(e))
    r !== "__proto__" && !N(n, r) && (t[r] = T(e[r], J.includes(r) ? n : Q(n, r)));
  return t;
}
function M(e) {
  const n = he(e);
  let t = le.get(n);
  return t || le.set(n, t = $(e) ? T(n, e) : n), t;
}
const le = /* @__PURE__ */ new WeakMap();
function K(e, n) {
  const t = {};
  for (const r of Object.keys(e)) {
    const s = n(r);
    s !== void 0 && (t[r] = s);
  }
  return Object.keys(t).length ? t : void 0;
}
const pe = (e, n) => K(e, (t) => {
  const r = e[t];
  return L(r) ? (
    // On an object `{ __old, __new: undefined }` becomes `{ __old }`, a delete.
    // A copy: filters and mapToPatch may edit it, and snapshots are shared
    K(
      r,
      (s) => Array.isArray(n) && r[s] === void 0 ? null : he(r[s])
    )
  ) : pe(r, n[t]);
});
function ee(e) {
  return e === "__proto__" || e === "constructor" || e === "prototype";
}
function Oe(e) {
  return /^(0|[1-9]\d*)$/.test(e);
}
function ve(e) {
  const n = Object.keys(e);
  return n.length > 0 && n.every(Oe) ? [] : {};
}
let z;
function we(e) {
  const n = z, t = z = [];
  try {
    e();
  } finally {
    z = n;
  }
  return t;
}
function O(e) {
  try {
    e();
  } catch (n) {
    z.push(n);
  }
}
function De(e, n) {
  let t = e.length;
  for (; t > 0 && !(t - 1 in e); ) t--;
  t !== e.length && O(() => e.length = t);
  for (const r of n.reverse())
    r < t && !(r in e) && O(() => e.splice(r, 1));
}
function Re(e, n, t) {
  for (let r = 0; r < e.length; r++)
    A(n, String(r), e[r], t);
  n.length > e.length && O(() => n.length = e.length);
}
function xe(e, n, t) {
  for (const r of Object.keys(n))
    !ee(r) && !N(e, r) && A(e, r, n[r], t);
  for (const r of Object.keys(e))
    !N(e, r) && !Object.hasOwn(n, r) && O(() => delete e[r]);
}
function A(e, n, t, r) {
  const s = r && e[n], c = Array.isArray(t);
  r && (c || F(t)) && m(s) && Array.isArray(s) === c && $(s, void 0, r) ? c ? Re(t, s, r) : xe(s, t, r) : O(() => e[n] = t);
}
function X(e, n, t) {
  const r = Array.isArray(e);
  let s;
  for (let c of Object.keys(n)) {
    if (ee(c)) continue;
    const i = n[c];
    if (r) {
      if (!Oe(c)) continue;
      +c > e.length && (c = String(e.length));
    }
    if (t && N(e, c)) continue;
    const f = L(i);
    if (f !== "__circular")
      if (f === "__removed" || f === "__old" && Object.keys(i).length === 1 || i === null && c in e)
        r && (s ?? (s = []), f === "__removed" && s.push(+c)), c in e && O(() => delete e[c]);
      else if (f === "__added" || f === "__new")
        A(e, c, i[f], t);
      else if (j(i)) {
        const d = e[c];
        m(d) ? X(d, i, t) : A(
          e,
          c,
          d == null || F(i) ? X(d == null ? ve(i) : {}, i, null) : i,
          t
        );
      } else i !== void 0 && A(e, c, i, t);
  }
  return s && De(e, s), e;
}
function H(e, n) {
  if (!F(n)) return e;
  const t = me(e, n) ? /* @__PURE__ */ new WeakMap() : null, r = we(() => X(e, n, t));
  if (r.length) throw r[0];
  return e;
}
const te = (e) => !e.allow && !e.deny.length && !e.names.size, V = (e) => String(e).replace(/(\.\*)+$/, "").split("."), Y = (e) => e.replace(/^\d+$/, "0"), de = (e, n) => e.filter(([t]) => t === "*" || t === n).map((t) => t.slice(1));
function B(e, n, t) {
  const r = Y(n);
  if (ee(n) || J.includes(n) || e.names.has(r)) return null;
  const s = de(e.deny, r);
  if (s.some((i) => !i.length)) return null;
  let c = e.allow && de(e.allow, t || r === "0" && e.item != null ? "*" : n);
  if (c) {
    if (!c.length) return null;
    c.some((i) => !i.length) && (c = null);
  }
  return { allow: c, deny: s, names: e.names, item: t };
}
function W(e, n) {
  if (!m(e)) return n.allow ? void 0 : e;
  const t = Array.isArray(e), r = t ? [] : {};
  for (const s of Object.keys(e)) {
    const c = B(n, s, t), i = c && W(e[s], c);
    c && i !== void 0 && (r[s] = i);
  }
  return r;
}
function U(e, n) {
  if (te(n) || e == null) return !1;
  if (!m(e)) return !!n.allow;
  const t = Array.isArray(e);
  return Object.keys(e).some((r) => {
    const s = B(n, r, t);
    return !s || U(e[r], s);
  });
}
function ne(e, n, t) {
  if (!U(t, n)) {
    const c = W(e, n);
    return c === void 0 ? c : { __new: c };
  }
  const r = Array.isArray(t);
  if (e ?? (e = r ? [] : {}), !m(e) || !m(t) || Array.isArray(e) !== r) return;
  const s = {};
  for (const c of /* @__PURE__ */ new Set([...Object.keys(e), ...Object.keys(t)])) {
    const i = B(n, c, r), f = i && (Object.hasOwn(e, c) ? ne(e[c], i, t[c]) : _e(i, t[c], { __removed: !0 }));
    f && (s[c] = f);
  }
  return s;
}
function _e(e, n, t) {
  return e.item || !U(n, e) ? t : ne(null, e, n);
}
function Pe(e, n, t, r) {
  if (te(n)) return e;
  const s = L(e);
  return j(e) && !s ? r && !m(t) && U(t, n) ? void 0 : Ee(e, n, t, r) : r ? s === "__circular" ? void 0 : e === null || s === "__removed" || s === "__old" ? _e(n, t, { [s === "__removed" ? s : "__old"]: !0 }) : ne(s ? e[s] : e, n, t) : s ? K(
    e,
    (c) => J.includes(c) ? W(e[c], n) : void 0
  ) : W(e, n);
}
function Ee(e, n, t, r) {
  return K(e, (s) => {
    const c = B(n, s, Array.isArray(t));
    return c ? Pe(e[s], c, t?.[s], r) : void 0;
  });
}
function Ie(e) {
  const n = (e.allowPaths ?? []).map(V), t = (e.allowKeys ?? []).map(V).filter((f) => f.length > 1 || !n.some((d) => d[0] === f[0])), r = [...n, ...t], s = (e.sensitiveKeys ?? []).map(String), c = (f) => /[.*]/.test(f), i = {
    allow: r.length ? r : null,
    deny: s.filter(c).map((f) => V(f).map(Y)),
    names: new Set(s.filter((f) => !c(f)).map(Y))
  };
  if (!te(i))
    return (f, d, k) => Ee(f, i, d, k);
}
let g;
function Me(e, n, t = {}) {
  const r = e;
  if (!r?.addEventListener && !("onmessage" in Object(r)))
    throw new TypeError("Arguments are (socket, store)");
  const s = Math.random().toString(36).substring(2);
  let c = M(n), i = !1, f = !1, d, k = p.DISCONNECTED, _ = 0, S;
  const re = t.throttleMs ?? t.throttle ?? 100, se = t.maxMessageSize ?? 1048576, Se = t.batchTimeWindow ?? 300, be = t.autoReconnect ?? !0, Ce = t.maxReconnectAttempts ?? 5, ge = t.reconnectDelay ?? 1e3, ce = t.prefix || "jods-sync", v = Ie(t);
  let D = !0;
  const R = (o) => {
    const u = o instanceof Error ? o : new Error(String(o));
    t.onError?.(u);
  }, w = (o) => {
    if (k !== o) {
      k = o;
      try {
        t.onConnectionStatusChange?.(o);
      } catch {
      }
    }
  }, G = () => [1, "open", void 0].includes(r.readyState), b = () => {
    if (!be || !D || _ >= Ce) {
      w(p.DISCONNECTED);
      return;
    }
    w(p.CONNECTING);
    const o = ge * 2 ** _;
    _++, clearTimeout(S), S = setTimeout(() => {
      if (![1, "open"].includes(r.readyState) && typeof r.reconnect == "function")
        try {
          r.reconnect();
        } catch {
          b();
        }
      else G() ? fe() : b();
    }, o);
  }, Ae = (o) => {
    if (!D) return;
    const u = () => {
      const h = o.data;
      if (!h)
        return;
      let a;
      try {
        a = JSON.parse(h);
      } catch {
        return;
      }
      if (_ = 0, w(p.CONNECTED), !j(a?.changes) || a.prefix && a.prefix !== ce || a.clientId === s)
        return;
      const E = M(n);
      let l = oe(
        t.mapFromPatch ? t.mapFromPatch(a.changes) : a.changes,
        E,
        !0
      );
      if (!l)
        return;
      if (Ne(l, E), t.sanitize && (l = t.sanitize(l)), t.onPatchReceive) {
        const q = {
          clientId: a.clientId,
          changes: l,
          prefix: a.prefix,
          timestamp: a.timestamp
        }, ue = t.onPatchReceive(q);
        if (ue === null)
          return;
        l = ue?.changes ?? q.changes;
      }
      if (v && (l = v(l, E, !0)), !l) return;
      const P = c !== E && !t.receiveOnly && H(T(c), T(l, n));
      f = !0;
      const y = g, I = g = /* @__PURE__ */ new Set();
      O(() => H(n, l)), f = !1, g = y, O(() => c = P || M(n)), I.forEach(O);
    };
    we(() => O(u)).forEach(R);
  }, oe = (o, u, h) => {
    const a = v ? v(o, u, h) : o;
    return a && (!t.filter || t.filter(a)) && Object.keys(a).length ? a : void 0;
  }, Ne = (o, u) => {
    const h = t.validateSchema;
    if (!h) return;
    if (typeof h != "function") {
      h.parse(H(JSON.parse(JSON.stringify(u)), o));
      return;
    }
    const a = h(o);
    if ((a?.valid ?? a) !== !0)
      throw new Error(
        a?.message || "Incoming changes failed validateSchema"
      );
  }, x = (o) => {
    if (f || !D || t.receiveOnly || !G())
      return;
    const u = M(n), h = pe(je(c, u) || {}, u);
    if (!h) {
      c = u;
      return;
    }
    if (t.batchUpdates && !o) {
      d ?? (d = setTimeout(() => {
        d = void 0, x(!0);
      }, Se));
      return;
    }
    let a = oe(
      h,
      u,
      !1
    );
    if (!a) {
      c = u;
      return;
    }
    if (t.mapToPatch)
      try {
        a = t.mapToPatch(a);
      } catch (y) {
        R(y);
        return;
      }
    const E = c;
    c = u;
    const l = {
      clientId: s,
      changes: a,
      prefix: ce,
      timestamp: Date.now()
    };
    if (t.onDiffSend)
      try {
        t.onDiffSend(l);
      } catch {
      }
    let P = !1;
    try {
      const y = JSON.stringify(l), I = y.length * 2;
      if (I > se)
        throw new Error(
          `Message size (${I} bytes) exceeds maximum allowed size (${se} bytes)`
        );
      P = !0, !r.send && r.postMessage ? r.postMessage(y) : r.send(y), _ = 0;
    } catch (y) {
      P && (c = E), /closed/i.test(String(y)) && C.close(), R(y);
    }
  }, ie = () => {
    i || f || (g ? g.add(ie) : re <= 0 ? x() : (i = !0, setTimeout(() => {
      i = !1, x();
    }, re)));
  }, fe = () => {
    w(p.CONNECTED), x(!0);
  }, C = {
    message: Ae,
    open: () => {
      clearTimeout(S), S = void 0, _ = 0, fe();
    },
    close: () => {
      w(p.DISCONNECTED), b();
    },
    error: (o) => {
      w(p.ERROR), o && R(o), b();
    }
  }, ae = (o) => Object.keys(C).forEach(o);
  ae((o) => {
    r.addEventListener ? r.addEventListener(o, C[o]) : "on" + o in r && (r["on" + o] = C[o]);
  });
  const Te = t.receiveOnly ? () => {
  } : ke(n, ie);
  return G() ? w(p.CONNECTED) : b(), () => {
    D = !1, clearTimeout(S), clearTimeout(d), Te(), ae((o) => {
      r.removeEventListener ? r.removeEventListener(o, C[o]) : "on" + o in r && (r["on" + o] = null);
    });
  };
}
function Je() {
  let e = p.DISCONNECTED;
  const n = /* @__PURE__ */ new Set();
  return {
    getStatus: () => e,
    setStatus: (t) => {
      e = t, n.forEach((r) => {
        try {
          r(e);
        } catch (s) {
          console.error("Error in sync status listener:", s);
        }
      });
    },
    onStatusChange: (t) => (n.add(t), () => {
      n.delete(t);
    })
  };
}
function Le(e, n, t = {}) {
  if (typeof n != "string")
    throw new TypeError("Arguments are (store, channelName)");
  const r = new BroadcastChannel(n), s = Me(r, e, {
    ...t,
    autoReconnect: !1,
    onError: (c) => {
      console.error("BroadcastChannel sync error:", c), t.onError?.(c);
    }
  });
  return () => {
    s(), r.close();
  };
}
export {
  p as SyncConnectionStatus,
  Je as createSyncStatusTracker,
  H as patch,
  Me as sync,
  Le as syncWithBroadcastChannel
};
//# sourceMappingURL=sync.js.map
