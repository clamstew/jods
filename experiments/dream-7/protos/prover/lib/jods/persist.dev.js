import { persist as g } from "./persist.js";
export * from "./persist.js";
import { untracked as v } from "./engine.js";
const h = /* @__PURE__ */ new Set(), d = (r) => JSON.stringify(
  [r],
  (i, e) => e && typeof e == "object" && !Array.isArray(e) ? Object.fromEntries(Object.entries(e).sort()) : e
), l = (r) => r !== void 0 && typeof r != "function";
function m(r, i, e) {
  const a = [...new Set(i)].map((t) => t.getState()), s = Object.keys(r).filter((t) => {
    if (h.has(t) || !l(r[t]) || t.startsWith("Symbol(") || t === "version" && e.version !== void 0) return !1;
    const o = a.filter((c) => Object.hasOwn(c, t)).map((c) => c[t]);
    if (o.length < 2 || !l(o[0])) return !1;
    const [u, ...y] = o.filter(l).map(d), f = d(r[t]);
    return f !== u && y.includes(f);
  });
  if (!s.length) return;
  s.forEach((t) => h.add(t));
  const n = s.slice(0, 3).map((t) => `"${t}"`).join(", ") + (s.length > 3 ? ", …" : "");
  console.warn(
    `[jods] persist() got several stores that have ${n} with different values. It saves one value for each key, the one of the last store. After a reload the first store gets it, and the others have their start value. Give the key another name in the store where it is new: what is already saved still loads. Or give each store its own persist() and key: persist(storage, a, { key: "a" }) and persist(storage, b, { key: "b" }). Then what is saved under the old key is not loaded.`
  );
}
const b = (r, i, e = {}) => {
  if (Array.isArray(i) && e && [Object.prototype, null].includes(Object.getPrototypeOf(e)) && // an instance can have private fields
  !("serialize" in e)) {
    const a = (s) => {
      const n = JSON.stringify(s);
      try {
        v(() => m(s, i, e));
      } catch {
      }
      return n;
    };
    e = new Proxy(e, {
      get: (s, n) => n === "serialize" ? a : s[n]
    });
  }
  return g(r, i, e);
};
export {
  b as persist
};
//# sourceMappingURL=persist.dev.js.map
