// A small html for the store experiments. Rows are matched by key, moved back to front.
// Missing on purpose: raw text holes, SVG roots, camelCase .props, nodes as values, moveBefore, a longest-run move, hydration.
const cache = new WeakMap(), M = "\u00a7", walk = (root) => document.createTreeWalker(root, 129);
export const html = (_s, ..._v) => ({ _s, _v });
const compile = (s) => {
  const t = document.createElement("template"), _p = [];
  let h = "", i = 0, n = 0, _k = -1;
  s.forEach((x, j) => { h += x; if (s[j + 1] != null) h += h.lastIndexOf("<") > h.lastIndexOf(">") ? M : `<!--${M}-->`; });
  t.innerHTML = h;
  const _t = t.content, w = walk(_t);
  // A hole at the start gets a fixed node before it, so a row always knows its first node.
  if (_t.firstChild?.data === M || !_t.firstChild) _t.prepend("");
  for (let node; (node = w.nextNode()); n++) {
    if (node.data === M) _p.push({ _n: n, _i: i++ });
    else for (const { name, value } of [...(node.attributes || [])]) {
      const _h = value.split(M);
      if (_h[1] == null) continue;
      node.removeAttribute(name);
      if (name === "key") _k = i; else _p.push({ _n: n, _i: i, _a: name, _h });
      i += _h.length - 1;
    }
  }
  return { _t, _p, _k };
};
const get = (s) => { let c = cache.get(s); c || cache.set(s, (c = compile(s))); return c; };
const make = (x, k, end) => {
  if (!x._s) { const n = document.createTextNode(x); end.before(n); return { _k: k, _x: x, _a: n, _z: n }; }
  const { _t, _p } = get(x._s), root = _t.cloneNode(true), w = walk(root), o = { _k: k, _s: x._s, _a: root.firstChild, _z: root.lastChild };
  let n = -1, node;
  o._p = _p.map((c) => { while (n < c._n) node = w.nextNode(), n++; return { _c: c, _n: node, _o: [] }; });
  update(o, x);
  end.before(root);
  return o;
};
const update = (o, x) => {
  if (o._x === x) return;
  o._x = x;
  if (!o._s) return void (o._a.data = x);
  for (const p of o._p) {
    const { _a, _i, _h } = p._c, node = p._n;
    let v = x._v[_i];
    if (!_a) { put(p, v); continue; }
    if (_h.length > 2 || _h[0] || _h[1]) v = _h.reduce((a, b, j) => a + (x._v[_i + j - 1] ?? "") + b);
    if (v === p._v) continue;
    const name = _a.slice(1);
    if (_a[0] === "@") p._v || node.addEventListener(name, (e) => p._v?.(e));
    else if (_a[0] === ".") node[name] = v;
    else if (_a[0] === "?") node.toggleAttribute(name, !!v);
    else if (v == null || v === false) node.removeAttribute(_a);
    else node.setAttribute(_a, v);
    p._v = v;
  }
};
const range = (o, fn) => { for (let n = o._a, next; n; n = next) { next = n === o._z ? 0 : n.nextSibling; fn(n); } };
const put = (p, v) => {
  if (!Array.isArray(v)) { // one text or template, the common case
    const o = p._o[0];
    if (o && !p._o[1] && v != null && typeof v !== "boolean" && o._s === v._s && (!v._s || get(v._s)._k < 0)) return update(o, v);
  }
  const old = new Map(p._o.map((o) => [o._k, o])), used = new Set();
  const next = [v].flat(Infinity).filter((x) => x != null && typeof x !== "boolean").map((x, i) => {
    const k = (x._s && x._v[get(x._s)._k]) ?? M + i, o = old.get(k);
    if (o && o._s === x._s && !used.has(o)) { used.add(o); update(o, x); return o; }
    return make(x, k, p._n);
  });
  for (const o of p._o) used.has(o) || range(o, (n) => n.remove());
  let ref = p._n;
  for (let i = next.length; i--; ref = next[i]._a) if (next[i]._z.nextSibling !== ref) { const to = ref; range(next[i], (n) => to.before(n)); }
  p._o = next;
};
/** Draws `v` into `root`. */
export const draw = (root, v) => put((root._part ||= { _n: root.appendChild(new Comment()), _o: [] }), v);
