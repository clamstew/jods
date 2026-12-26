import { s as A, m as K } from "./web-storage-DsrsvzSR.js";
const d = JSON.stringify;
function p(r) {
  return new Promise((h, E) => {
    r.onsuccess = r.oncomplete = () => h(r.result), r.onerror = r.onabort = (s) => E(s.target.error);
  });
}
async function R(r, h, E) {
  const s = E || Object(h), m = typeof h == "string" ? h : s.key || "jods", I = s.dbName || "jods", l = s.storeName || "persist", w = I + `
` + l + `
` + m;
  let a;
  const C = (e) => new Promise((t, c) => {
    const n = indexedDB.open(I, e);
    n.onupgradeneeded = () => {
      const o = n.result;
      o.objectStoreNames.contains(l) || o.createObjectStore(l);
    }, n.onsuccess = () => {
      const o = n.result;
      o.onversionchange = o.onclose = () => {
        o.close(), a == o && (a = void 0);
      }, t(a = o);
    }, n.onerror = () => c(n.error);
  }), v = async (e) => {
    try {
      const t = a || await C(e);
      return t.objectStoreNames.contains(l) ? t : (a = void 0, t.close(), v(t.version + 1));
    } catch (t) {
      if (a = void 0, t?.name == "VersionError") return v();
      throw t;
    }
  };
  try {
    await v();
  } catch {
    return () => {
    };
  }
  const { version: N, debounceMs: L = 100 } = s, M = (e) => s.include?.includes(e) == !1 || s.exclude?.includes(e) || e == "version" && N != null;
  let x = s.onError || console.error, j, J, u = "{}", f, b;
  const P = () => {
    const e = JSON.parse(d(r));
    for (const t in e) M(t) && delete e[t];
    return e.version = N ?? e.version, d(e);
  }, B = async (e) => {
    b = 1;
    try {
      const t = e && JSON.parse(d(r)), n = (a || await v()).transaction(l).objectStore(l);
      let o = await p(n.get(m));
      J = await p(n.get([m]));
      try {
        const [g, i] = JSON.parse(sessionStorage[w]);
        "" + o + J == g ? o = i : sessionStorage.removeItem(w);
      } catch {
      }
      if (o && o != j) {
        const g = JSON.parse(u);
        u = 0;
        let i = JSON.parse(j = o);
        if (A(i) == 1 && N != null && N !== i.version && (i = e ? 0 : s.migrate ? s.migrate(i) : {}), A(i) == 1) {
          u = d(i);
          const H = f;
          K(
            r,
            i,
            e,
            (S) => M(S) || e && (d(g[S]) == d(i[S]) || d(t[S]) != d(r[S]))
          ), f = H;
        }
      }
    } catch (t) {
      b = u = 0, x?.(t);
    }
    b = 0, y();
    try {
      u && sessionStorage[w] && D();
    } catch {
    }
  };
  let O = 0;
  const D = () => O = (async () => {
    try {
      const e = P(), c = (a || await v()).transaction(l, "readwrite").objectStore(l);
      if (!u) {
        const o = m + ".backup", g = await p(c.get(m));
        g && !await p(c.get(o)) && await p(c.put(g, o));
      }
      const n = Math.random();
      c.put(e, m), c.put(n, [m]), c.transaction.commit?.(), await p(c.transaction), j = u = e, J = n;
      try {
        sessionStorage.removeItem(w);
      } catch {
      }
    } catch (e) {
      x?.(e), x = s.onError;
    }
  })(), y = () => {
    f && !b && (f = 0, D());
  };
  await B();
  const V = () => {
    try {
      f && u && (sessionStorage[w] = d(["" + j + J, P()]));
    } catch {
    }
    y();
  }, F = () => {
    document.hidden && V();
  };
  let q;
  const G = r.subscribe(() => {
    q && (clearTimeout(f), f = setTimeout(y, L), L || y()), q = 1;
  }), z = (e) => {
    const t = globalThis;
    t[e]?.("pageshow", B), t[e]?.("pagehide", V), t[e]?.("visibilitychange", F);
  };
  z("addEventListener");
  const T = () => {
    a?.close(), a = void 0;
  };
  return () => {
    z("removeEventListener"), G(), b = 0, y(), O ? O.then(T, T) : T();
  };
}
export {
  R as persist
};
//# sourceMappingURL=persist-indexeddb.js.map
