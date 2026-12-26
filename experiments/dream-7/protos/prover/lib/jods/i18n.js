const b = /\{(\w+)\}/g;
function g(e, o) {
  let t = e;
  const n = o.split(".");
  for (let r = 0; r < n.length; r++) {
    if (t == null || typeof t != "object" || !Object.hasOwn(t, n[r]))
      return;
    t = t[n[r]];
  }
  return t;
}
function s(e, o) {
  return o ? e.replace(b, (t, n) => {
    const r = Object.hasOwn(o, n) ? o[n] : null;
    return r == null ? t : String(r);
  }) : e;
}
const a = /* @__PURE__ */ new Map();
function l(e, o, t) {
  const n = e.name + o + JSON.stringify(t);
  let r = a.get(n);
  return r || a.set(n, r = new e(o, t)), r;
}
function p(e, o, t) {
  const n = l(Intl.PluralRules, t).select(o);
  return e[n] ?? e.other;
}
function m(e, o, t, n) {
  const r = g(e, o);
  if (typeof r == "string") return s(r, t);
  if (r && typeof r == "object" && typeof r.other == "string") {
    const c = Number(t?.count ?? 0);
    return s(p(r, c, n), t);
  }
}
function w(e) {
  const o = (t, n) => {
    const r = e.locale, c = e.fallback, i = e.messages, f = m(i?.[r], t, n, r);
    if (f != null) return f;
    if (c && c !== r) {
      const u = m(i?.[c], t, n, c);
      if (u != null) return u;
    }
    return t;
  };
  return o.number = (t, n) => l(Intl.NumberFormat, e.locale, n).format(t), o.currency = (t, n, r) => l(Intl.NumberFormat, e.locale, {
    ...r,
    style: "currency",
    currency: n
  }).format(t), o.date = (t, n) => l(Intl.DateTimeFormat, e.locale, n).format(
    t instanceof Date ? t : new Date(t)
  ), o.relativeTime = (t, n, r) => l(Intl.RelativeTimeFormat, e.locale, r).format(t, n), o.list = (t, n) => l(Intl.ListFormat, e.locale, n).format(Array.from(t)), o;
}
export {
  w as i18n
};
//# sourceMappingURL=i18n.js.map
