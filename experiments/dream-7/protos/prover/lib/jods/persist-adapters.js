function g(u, o) {
  const n = () => new Promise((c, a) => {
    const t = indexedDB.open(u, 1);
    t.onupgradeneeded = () => {
      const e = t.result;
      e.objectStoreNames.contains(o) || e.createObjectStore(o);
    }, t.onsuccess = () => c(t.result), t.onerror = () => a(t.error);
  });
  return {
    async getItem(c) {
      const a = await n();
      return new Promise((t, e) => {
        const r = a.transaction(o, "readonly"), s = r.objectStore(o).get(c);
        s.onsuccess = () => t(s.result || null), s.onerror = () => e(s.error), r.oncomplete = () => a.close();
      });
    },
    async setItem(c, a) {
      const t = await n();
      return new Promise((e, r) => {
        const i = t.transaction(o, "readwrite"), l = i.objectStore(o).put(a, c);
        l.onsuccess = () => e(), l.onerror = () => r(l.error), i.oncomplete = () => t.close();
      });
    },
    async removeItem(c) {
      const a = await n();
      return new Promise((t, e) => {
        const r = a.transaction(o, "readwrite"), s = r.objectStore(o).delete(c);
        s.onsuccess = () => t(), s.onerror = () => e(s.error), r.oncomplete = () => a.close();
      });
    }
  };
}
function h(u, o, n) {
  const c = {
    "Content-Type": "application/json",
    ...o ? { Authorization: `Bearer ${o}` } : {},
    ...n?.headers || {}
  }, a = (t, e) => fetch(`${u}/${t}`, {
    ...e,
    headers: c,
    // Old browsers have no AbortSignal.timeout(). There the option does nothing.
    ...n?.timeout && {
      signal: AbortSignal.timeout?.(n.timeout)
    }
  });
  return {
    async getItem(t) {
      try {
        const e = await a(t);
        if (!e.ok) {
          if (e.status === 404)
            return null;
          throw new Error(`API error: ${e.status}`);
        }
        return await e.text();
      } catch (e) {
        throw console.error("Failed to get item:", e), e;
      }
    },
    async setItem(t, e) {
      try {
        const r = await a(t, { method: "PUT", body: e });
        if (!r.ok)
          throw new Error(`API error: ${r.status}`);
      } catch (r) {
        throw console.error("Failed to set item:", r), r;
      }
    },
    async removeItem(t) {
      try {
        const e = await a(t, { method: "DELETE" });
        if (!e.ok)
          throw new Error(`API error: ${e.status}`);
      } catch (e) {
        throw console.error("Failed to remove item:", e), e;
      }
    }
  };
}
function y(u = {}) {
  let o = { ...u };
  return {
    getItem(n) {
      return o[n] || null;
    },
    setItem(n, c) {
      o[n] = c;
    },
    removeItem(n) {
      delete o[n];
    },
    // Helper method to clear all data (not required by the interface)
    clear() {
      o = {};
    },
    // Helper method to get all stored data (not required by the interface)
    getAll() {
      return { ...o };
    }
  };
}
const w = (u, o) => {
  const n = new TextEncoder().encode(u), c = new TextEncoder().encode(o), a = new Uint8Array(n.length);
  for (let t = 0; t < n.length; t++)
    a[t] = n[t] ^ c[t % c.length];
  return btoa(String.fromCharCode(...a));
}, f = (u, o) => {
  try {
    const n = new Uint8Array(
      atob(u).split("").map((t) => t.charCodeAt(0))
    ), c = new TextEncoder().encode(o), a = new Uint8Array(n.length);
    for (let t = 0; t < n.length; t++)
      a[t] = n[t] ^ c[t % c.length];
    return new TextDecoder().decode(a);
  } catch (n) {
    return console.error("Failed to decrypt data", n), null;
  }
};
function p(u, o, n = {}) {
  const {
    encrypt: c = w,
    decrypt: a = f,
    keyPrefix: t = "encrypted_",
    logErrors: e = !0
  } = n, r = (i) => `${t}${i}`;
  return {
    async getItem(i) {
      try {
        const s = await u.getItem(r(i));
        if (!s) return null;
        const l = a(s, o);
        if (!l) throw new Error("Could not decrypt the stored value");
        return l;
      } catch (s) {
        throw e && console.error(`Failed to decrypt item ${i}:`, s), s;
      }
    },
    async setItem(i, s) {
      try {
        const l = c(s, o);
        await u.setItem(r(i), l);
      } catch (l) {
        throw e && console.error(`Failed to encrypt item ${i}:`, l), l;
      }
    },
    async removeItem(i) {
      try {
        await u.removeItem?.(r(i));
      } catch (s) {
        throw e && console.error(`Failed to remove item ${i}:`, s), s;
      }
    }
  };
}
function I(u) {
  const o = y(), n = (e) => {
    try {
      const r = "__storage_test__";
      return e.setItem?.(r, r), e.removeItem?.(r), !0;
    } catch {
      return !1;
    }
  }, c = u.filter((e) => {
    try {
      return n(e);
    } catch {
      return !1;
    }
  }), a = new Map(
    c.map((e) => [e, /* @__PURE__ */ new Map()])
  ), t = (e, r) => a.get(e).get(r) === !1;
  return {
    async getItem(e) {
      let r, i = !1;
      for (const l of c)
        try {
          const d = await l.getItem?.(e);
          if (a.get(l).set(e, !0), d !== null)
            return d;
        } catch (d) {
          const m = a.get(l);
          m.get(e) ? i = !0 : m.set(e, !1), r = d;
        }
      const s = await o.getItem(e);
      if (s === null && (i || r && c.every((l) => t(l, e))))
        throw r;
      return s;
    },
    async setItem(e, r) {
      let i = null;
      for (const s of c)
        if (!t(s, e))
          try {
            await s.setItem?.(e, r);
            return;
          } catch (l) {
            i = l;
            continue;
          }
      o.setItem(e, r), i && c.length > 0 && console.warn(
        "Failed to write to preferred storage mechanisms, falling back to memory storage",
        i
      );
    },
    async removeItem(e) {
      const r = c.map((i) => {
        try {
          return i.removeItem?.(e);
        } catch {
          return Promise.resolve();
        }
      });
      await Promise.all(r), o.removeItem?.(e);
    }
  };
}
export {
  h as createAPIStorage,
  p as createEncryptedStorage,
  I as createFallbackStorage,
  g as createIndexedDBStorage,
  y as createMemoryStorage
};
//# sourceMappingURL=persist-adapters.js.map
