import { store, view } from "../../shared/store.js";
// The browser's own parser reads the html once per call site, then each call builds plain vnodes from that tree.
const sites = new WeakMap(), doc = document, HOLE = /\$(\d+)\$/;
const read = (n, s) => {
  if (n.nodeType > 1) { const bits = n.data.split(HOLE); return (v) => bits.map((b, i) => (i % 2 ? v[b] : b)); }
  const kids = [...(n.content || n).childNodes].map((c) => read(c, s)), props = [];
  let key;
  for (const { name, value } of n.attributes || []) {
    const bits = value.split(HOLE), own = bits[1] ? s[bits[1]].match(/([^\s=]+)=["']?[^"'=]*$/)[1] : name;
    if (own === "key") key = bits[1]; else props.push([own, bits]);
  }
  return (v) => ({ _t: n.localName, _k: v[key], _c: kids.map((k) => k(v)),
    _p: props.map(([name, b]) => [name, b.length === 3 && !b[0] && !b[2] ? v[b[1]] : b.map((x, i) => (i % 2 ? v[x] ?? "" : x)).join("")]) });
};
const html = (s, ...v) => {
  let site = sites.get(s);
  if (!site) { const t = doc.createElement("template"); t.innerHTML = s.map((x, i) => x + (i < v.length ? `$${i}$` : "")).join(""); sites.set(s, site = read(t, s)); }
  return site(v)._c;
};
const make = (v) => (v._e = v._t ? doc.createElement(v._t) : doc.createTextNode(v._d), v._t && patch(v, { _p: [], _c: [] }), v._e);
const patch = (v, old) => {
  const e = v._e = v._e || old._e;
  if (!v._t) { if (v._d !== old._d) e.data = v._d; return; }
  v._p.forEach(([name, x], i) => {
    const was = old._p[i]?.[1], rest = name.slice(1);
    if (name[0] === "@") e["on" + rest] = x;
    else if (name[0] === ".") { if (e[rest] !== x) e[rest] = x; }
    else if (x !== was) name[0] === "?" ? e.toggleAttribute(rest, !!x) : x == null || x === false ? e.removeAttribute(name) : e.setAttribute(name, x);
  });
  children(e, v, old._c);
};
const children = (e, v, before) => {
  const old = new Map(before.map((x) => [x._k, x])), stay = new Set();
  // Text keeps its place in the list as its key, so an empty hole does not move the others.
  v._c = v._c.flat(9).flatMap((c, i) => (c == null || c === true || c === false || c === "" ? [] : [c._t ? c : { _d: String(c) }].map((c) => (c._k ??= "$" + i, c))));
  for (const c of v._c) { const o = old.get(c._k); if (o && o._t === c._t) old.delete(c._k), stay.add(o._e), patch(c, o); else make(c); }
  const was = before.filter((x) => stay.has(x._e) || x._e.remove());
  let j = 0;
  for (const { _e } of v._c) {
    while (was[j] && !stay.has(was[j]._e)) j++;
    if (_e === was[j]?._e) j++;
    else if (_e === was[j + 1]?._e) j += 2;
    else e.insertBefore(_e, was[j]?._e || null);
    stay.delete(_e);
  }
};
const mount = (root, render) => { let old = { _c: [] }; view(root, () => { const v = { _c: [render()] }; children(root, v, old._c); old = v; }); };
export { store, html, mount };
