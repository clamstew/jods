/** As `apply`, but `s` stays as it was: only the parts on the way to a change are copied. */
const at = (l, id) => l.findIndex((r) => r?.id === id);
export const patch = (s, recs) => {
  const mine = new Set(), own = (o, k) => { const v = o[k]; if (!v || typeof v !== "object" || mine.has(v)) return v; const c = Array.isArray(v) ? [...v] : { ...v }; mine.add(c); return (o[k] = c); };
  const top = { s };
  for (const { p, v, o, a, l } of recs) {
    let t = own(top, "s"); const k = p.at(-1);
    for (let i = 0; t && i < p.length - 1; i++) t = own(t, Array.isArray(t) ? at(t, p[i]) : p[i]);
    if (!t || typeof t !== "object" || !l === Array.isArray(t)) continue;
    if (l) {
      const i = at(t, k), r = v === undefined && o === undefined ? t[i] : v;
      if (i >= 0) t.splice(i, 1);
      if (r) t.splice(a === undefined ? 0 : at(t, a) + 1 || t.length, 0, r);
    } else if (v === undefined) delete t[k];
    else t[k] = v;
  }
  return top.s;
};
