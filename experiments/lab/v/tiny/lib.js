import { store, view } from "../../shared/store.js";
const compiled = new WeakMap(), doc = document;
const html = (_s, ..._v) => ({ _s, _v });
// A hole becomes the marker $0$ in an attribute, or a comment $0$ that ends its content.
const compile = (s) => {
  const t = doc.createElement("template"), parts = [];
  let h = s[0].trim() ? "" : "<!---->"; // a fixed first node, so a row knows where it starts
  s.forEach((x, i) => { h += x; if (i < s.length - 1) h += h.lastIndexOf("<") > h.lastIndexOf(">") ? `$${i}$` : `<!--$${i}$-->`; });
  t.innerHTML = h;
  const w = doc.createTreeWalker(t.content, 129);
  for (let n, i = 0; (n = w.nextNode()); i++) {
    if (n.nodeType > 1) { if (n.data[0] === "$") parts.push({ _i: i, _h: parseInt(n.data.slice(1)) }); }
    else for (const { name, value } of [...n.attributes]) {
      const bits = value.split(/\$(\d+)\$/);
      if (bits[1]) {
        n.removeAttribute(name);
        const own = s[bits[1]].match(/([^\s=]+)=["']?[^"'=]*$/)[1]; // the parser made the name lower case
        if (own === "key") t._k = bits[1]; else parts.push({ _i: i, _h: bits[1], _n: own, _b: bits });
      }
    }
  }
  t._p = parts;
  return t;
};
const template = (s) => { let t = compiled.get(s); if (!t) compiled.set(s, t = compile(s)); return t; };
const make = (r) => {
  if (!r._s) { const n = doc.createTextNode(r._v); return { _v: r._v, _a: n, _z: n, _f: n }; }
  const t = template(r._s), f = doc.importNode(t.content, true), w = doc.createTreeWalker(f, 129);
  let i = -1, n;
  const item = { _s: r._s, _a: f.firstChild, _z: f.lastChild, _f: f, _p: t._p.map((p) => { while (i < p._i) n = w.nextNode(), i++; return { ...p, _e: n, _o: [] }; }) };
  update(item, r);
  return item;
};
const update = (item, r) => {
  if (!r._s) { if (item._v !== r._v) item._a.data = item._v = r._v; return; }
  for (const p of item._p) {
    const e = p._e, name = p._n, bits = p._b;
    let v = r._v[p._h];
    if (!name) { children(p, v); continue; }
    if (bits[3] || bits[0] || bits[2]) v = bits.map((b, i) => (i % 2 ? r._v[b] ?? "" : b)).join("");
    const rest = name.slice(1);
    if (name[0] === "@") { if (!p._l) e.addEventListener(rest, (x) => p._l?.(x)); p._l = v; }
    else if (name[0] === ".") { if (e[rest] !== v) e[rest] = v; }
    else if (p._l !== v) { p._l = v; name[0] === "?" ? e.toggleAttribute(rest, !!v) : v == null || v === false ? e.removeAttribute(name) : e.setAttribute(name, v); }
  }
};
const take = (item) => {
  const range = doc.createRange();
  range.setStartBefore(item._a); range.setEndAfter(item._z);
  return range.extractContents();
};
const children = (p, v) => {
  const old = new Map(p._o.map((x) => [x._k, x])), all = [], stay = new Set();
  [v].flat(9).forEach((r, i) => {
    if (r == null || r === true || r === false) return;
    if (!r._s) r = { _v: String(r) };
    const k = r._v[r._s && template(r._s)._k] ?? "$" + i;
    let item = old.get(k);
    if (item && item._s === r._s) old.delete(k), stay.add(item), update(item, r); else (item = make(r))._k = k;
    all.push(item);
  });
  // Rows that stay in order are not touched. One look ahead makes a swap two moves.
  const was = p._o.filter((x) => stay.has(x) || !take(x)) // two rows with one key: the second is made new;
  let j = 0;
  for (const x of all) {
    while (was[j] && !stay.has(was[j])) j++;
    if (x === was[j]) j++;
    else if (was[j] && x === was[j + 1]) j += 2;
    else p._e.parentNode.insertBefore(x._f || take(x), was[j] ? was[j]._a : p._e);
    x._f = 0; stay.delete(x);
  }
  p._o = all;
};
const mount = (root, render) => {
  const p = { _o: [], _e: root.appendChild(doc.createComment("")) };
  view(root, () => children(p, render()));
};
export { store, html, mount };
