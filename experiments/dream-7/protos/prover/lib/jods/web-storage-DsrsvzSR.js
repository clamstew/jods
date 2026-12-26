function a(o) {
  return o == "__proto__" || o == "constructor" || o == "prototype";
}
const s = (o) => Array.isArray(o) ? 2 : o && typeof o == "object";
function p(o, t, f, i) {
  const c = o[Symbol.for("jods.n")]?.o || o;
  for (const n in f && c)
    n in t || i?.(n) || typeof c[n] == "function" || delete o[n];
  for (const n in t)
    try {
      if (a(n) || i?.(n) || c[n]?.[Symbol.for("jods.cv")]) continue;
      const y = o[n], e = t[n], r = s(e);
      r && r == s(y) ? p(y, e, f || r > 1) : o[n] = e;
    } catch {
    }
  s(t) > 1 && (o.length = t.length);
}
export {
  a as b,
  p as m,
  s
};
//# sourceMappingURL=web-storage-DsrsvzSR.js.map
