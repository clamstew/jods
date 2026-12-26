import { isOpen as D, open as F, close as G } from "./engine.js";
import { s as g, b as H, m as K } from "./web-storage-DsrsvzSR.js";
const l = JSON.stringify, b = (e, t) => {
  try {
    return JSON.parse(e || l(t));
  } catch {
  }
}, q = (e, t, c, o) => {
  const i = g(c);
  i && i == g(e[t]) ? K(e[t], c, o || i > 1) : c === void 0 ? delete e[t] : e[t] = c;
}, I = (...e) => new Set(l(e).match(/"id":[^,}]+/g)).size, A = (e, t, c, o) => {
  const i = g(t);
  if (l(e) == l(t)) return c;
  if (l(e) == l(c)) return t;
  if (o > 1 || !i || i != g(c)) throw 0;
  for (const u in { ...e, ...c }) t[u] = A(e[u], t[u], c[u], i);
  return i > 1 ? t.filter(l) : t;
};
function Q(e, t, c) {
  globalThis.__jods?.persist(e, typeof t == "string" ? t : (c || Object(t)).key || "jods");
  const o = c || Object(t), i = typeof t == "string" ? t : o.key || "jods", u = globalThis, { version: h, debounceMs: J = 100 } = o, L = (n) => H(n) || o.include?.includes(n) == !1 || o.exclude?.includes(n) || n == "version" && h != null;
  let d, a = { ...b("", e) }, v, S, N = o.onError || console.error, T, p;
  const x = (n) => {
    if ((n?.key ?? i) == i)
      try {
        const E = !d, m = (d = localStorage).getItem(i);
        let f = b("", e), r = b(m);
        g(r) == 1 && h != null && h !== r.version && (r = E && (o.migrate ? o.migrate(r) : (S = m) && 0));
        let j;
        try {
          j = g(r) == 1 && (o.validate ? o.validate(r) : 1);
        } catch {
        }
        j?.valid ?? j ? (S = m, v = { ...v, ...r }) : r = a, T = 1;
        const B = !D(e);
        F(e);
        let w = 2;
        for (const s in v)
          try {
            if (!L(s) && l(r[s]) != l(a[s])) {
              const M = (!n || p || !B) && l(f[s]) != l(a[s]);
              M && w > 1 && g(f[s]) && (w = 1 + I(a, r) + I(a, e) - I(a, r, e) - I(a));
              const C = M ? b("", A(a[s], f[s], r[s], w)) : r[s];
              q(a, s, b("", r[s]), !0), q(e, s, C, !E);
            }
          } catch {
          }
        try {
          G();
        } catch {
        }
        if (T = 0, !n) {
          f = b("", e);
          for (const s in f) L(s) && delete f[s];
          f.version = h ?? f.version, m && m != S && !d.getItem(i + ".backup") && d.setItem(i + ".backup", m), d.setItem(i, l(f)), v = a = f;
        }
      } catch (E) {
        d && (N?.(E), N = o.onError, n || p || (p = o));
      }
  }, y = () => {
    clearTimeout(p), p && x(p = 0);
  }, k = e.subscribe(() => {
    !T && d && (clearTimeout(p), p = setTimeout(y, J), J || y());
  });
  x({});
  const z = (n) => {
    u[n]?.("storage", x), u[n]?.("pageshow", x), u[n]?.("pagehide", y), u[n]?.("visibilitychange", y);
  };
  return d ? z("addEventListener") : k(), () => {
    z("removeEventListener"), k(), y();
  };
}
export {
  Q as persist
};
//# sourceMappingURL=persist-local.js.map
