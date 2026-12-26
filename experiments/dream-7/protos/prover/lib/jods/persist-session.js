import { s as S, m as T } from "./web-storage-DsrsvzSR.js";
function I(g, d, J) {
  const t = J || Object(d), f = typeof d == "string" ? d : t.key || "jods";
  let n;
  const { version: l, debounceMs: p = 100 } = t, v = (s) => t.include?.includes(s) == !1 || t.exclude?.includes(s) || s == "version" && l != null;
  let b = t.onError || console.error, a = {}, h, c;
  const i = (s) => {
    const m = n;
    try {
      const o = (n = sessionStorage).getItem(f);
      if (c) {
        c = 0;
        const r = JSON.parse(JSON.stringify(g));
        for (const e in r) v(e) && delete r[e];
        r.version = l ?? r.version, !a && o && !n.getItem(f + ".backup") && n.setItem(f + ".backup", o), n.setItem(f, JSON.stringify(r)), a = r;
      } else if (o && s?.persisted) {
        const r = a;
        a = 0;
        let e = JSON.parse(o);
        S(e) == 1 && l != null && l !== e.version && (e = m ? 0 : t.migrate ? t.migrate(e) : {}), S(e) == 1 && (a = JSON.parse(o), T(
          g,
          e,
          m,
          (u) => v(u) || JSON.stringify(e[u]) == JSON.stringify(r[u])
        ), c = 0);
      }
    } catch (o) {
      n && (b?.(o), m && (b = t.onError));
    }
  };
  if (i({ persisted: 1 }), !n) return i;
  const N = g.subscribe(() => {
    h && (clearTimeout(c), c = setTimeout(i, p), p || i()), h = 1;
  }), y = (s) => {
    globalThis[s]?.("pageshow", i), globalThis[s]?.("pagehide", i), globalThis[s]?.("visibilitychange", i);
  };
  return y("addEventListener"), () => {
    y("removeEventListener"), N(), i();
  };
}
export {
  I as persist
};
//# sourceMappingURL=persist-session.js.map
