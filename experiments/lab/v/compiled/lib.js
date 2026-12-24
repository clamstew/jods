import { store, view } from "../../shared/store.js";
// What is left at run time: clone, set an attribute, and the keyed list. The plugin writes the rest.
const doc = document;
export const $site = (h, _bind, _key) => { const t = doc.createElement("template"); t.innerHTML = h; return { _f: t.content, _bind, _key }; };
export const $row = (_s, _v) => ({ _s, _v });
export const $attr = (e, name, v) => { v == null || v === false ? e.removeAttribute(name) : e.setAttribute(name, v); };
const make = (r) => {
  if (!r._s) { const n = doc.createTextNode(r._v); return { _a: n, _z: n, _f: n, _u: (v) => { if (n.data !== v) n.data = v; } }; }
  const f = doc.importNode(r._s._f, true), item = { _s: r._s, _a: f.firstChild, _z: f.lastChild, _f: f, _u: r._s._bind(f) };
  item._u(r._v);
  return item;
};
const take = (item) => {
  const range = doc.createRange();
  range.setStartBefore(item._a); range.setEndAfter(item._z);
  return range.extractContents();
};
export const $kids = (p, v) => {
  if (typeof v !== "object" && v === p._l) return;
  p._l = v;
  const old = new Map(p._o.map((x) => [x._k, x])), all = [], stay = new Set();
  [v].flat(9).forEach((r, i) => {
    if (r == null || r === true || r === false) return;
    if (!r._s) r = { _v: String(r) };
    const k = r._v[r._s?._key] ?? "$" + i;
    let item = old.get(k);
    if (item && item._s === r._s) old.delete(k), stay.add(item), item._u(r._v); else (item = make(r))._k = k;
    all.push(item);
  });
  const was = p._o.filter((x) => stay.has(x) || !take(x));
  let j = 0;
  for (const x of all) {
    while (was[j] && !stay.has(was[j])) j++;
    if (x === was[j]) j++;
    else if (was[j] && x === was[j + 1]) j += 2;
    else (p._b || p._e.parentNode).insertBefore(x._f || take(x), was[j] ? was[j]._a : p._e);
    x._f = 0; stay.delete(x);
  }
  p._o = all;
};
export const mount = (root, render) => {
  const p = { _o: [], _e: root.appendChild(doc.createComment("")) };
  view(root, () => $kids(p, render()));
};
export { store };
