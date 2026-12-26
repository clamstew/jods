function B(l, m, s, p, g = (n) => n, d = (n, i) => i(n)) {
  const n = /* @__PURE__ */ new Map();
  m.forEach((e, c) => n.set(e, c));
  const i = l.getRootNode().activeElement;
  let a = -1;
  l.contains(i) && s.forEach((e, c) => d(e, (o) => o.contains(i) && (a = c), l));
  const v = n.get(s[a]), f = [];
  for (let e = s.length; e--; ) {
    const c = n.get(s[e]);
    if (c == null || (e - a) * (c - v) < 0) continue;
    let o = 0, h = f.length;
    for (; o < h; ) {
      const u = o + h >> 1;
      f[u][1] > c ? o = u + 1 : h = u;
    }
    f[o] = [s[e], c, f[o - 1]];
  }
  let t = f.pop();
  for (const e of s) {
    for (; t && g(t[0]).parentNode !== l; ) t = t[2];
    t?.[0] === e ? t = t[2] : d(e, (o) => l[l.moveBefore && o.parentNode === l ? "moveBefore" : "insertBefore"](o, t ? g(t[0]) : p), n.has(e) && l);
  }
}
export {
  B as a
};
//# sourceMappingURL=arrange-Cs2s1WzZ.js.map
