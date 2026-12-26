import { a as g } from "./arrange-Cs2s1WzZ.js";
const r = /* @__PURE__ */ new WeakMap();
function k(n, a, f, u) {
  const h = r.get(n) || /* @__PURE__ */ new Map(), o = /* @__PURE__ */ new Map(), s = [], l = a || [], m = l.length;
  for (let e = 0; e < m; e++) {
    const i = l[e], t = f(i, e);
    if (t == null || o.has(t))
      continue;
    const c = u(i, e, h.get(t));
    c != null && (o.set(t, c), s.push(c));
  }
  const p = new Set(s), d = Array.from(n.childNodes).filter((e) => p.has(e) || e.remove());
  g(n, d, s, null), r.set(n, o);
}
export {
  k as reconcileList
};
//# sourceMappingURL=list.js.map
