function A(e, t) {
  return c(e, t) ? void 0 : h(e, t);
}
const f = (e) => e !== null && typeof e == "object";
function c(e, t, n, i) {
  if (e === t || e !== e && t !== t) return !0;
  if (!f(e) || !f(t)) return !1;
  if (n ?? (n = /* @__PURE__ */ new WeakMap()), i ?? (i = /* @__PURE__ */ new WeakSet()), n.has(e) || i.has(t)) return n.get(e) === t;
  n.set(e, t), i.add(t);
  let s = Array.isArray(e) === Array.isArray(t);
  if (s && Array.isArray(e)) {
    s = e.length === t.length;
    for (let l = 0; s && l < e.length; l++) s = c(e[l], t[l], n, i);
  } else if (s) {
    const l = Object.keys(e);
    s = l.length === Object.keys(t).length && l.every((r) => Object.hasOwn(t, r) && c(e[r], t[r], n, i));
  }
  return n.delete(e), i.delete(t), s;
}
function h(e, t, n, i) {
  if (!f(e) || !f(t) || Array.isArray(e) !== Array.isArray(t))
    return { __old: e, __new: t };
  if (n ?? (n = /* @__PURE__ */ new WeakMap()), i ?? (i = /* @__PURE__ */ new WeakSet()), n.has(e) || i.has(t)) return { __circular: !0 };
  n.set(e, t), i.add(t);
  const s = {}, l = (r, d, u) => {
    if (!d) s[r] = { __added: t[r] };
    else if (!u) s[r] = { __removed: e[r] };
    else if (!c(e[r], t[r])) {
      const o = h(e[r], t[r], n, i);
      Object.keys(o).length && (s[r] = o);
    }
  };
  if (Array.isArray(e))
    for (let r = 0; r < e.length || r < t.length; r++) l(r, r < e.length, r < t.length);
  else
    for (const r of /* @__PURE__ */ new Set([...Object.keys(e), ...Object.keys(t)]))
      l(r, Object.hasOwn(e, r), Object.hasOwn(t, r));
  return n.delete(e), i.delete(t), s;
}
export {
  A as d,
  f as i
};
//# sourceMappingURL=walk-DnVhFm8c.js.map
