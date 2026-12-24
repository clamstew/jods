import { store, view } from "./store.js";
// v/tiny with one difference: BULK or more new rows in an empty list are made together. MODE and BULK come from the plugin.
//   one: a clone per row, one insert. clone: clones of a chunk of 100 rows. html: one string with the values in it.
const compiled = new WeakMap(), doc = document;
const html = (_s, ..._v) => ({ _s, _v });
const compile = (s) => {
  const t = doc.createElement("template"), parts = [];
  let h = s[0].trim() ? "" : "<!---->", i = 0;
  s.forEach((x, i) => { h += x; if (i < s.length - 1) h += h.lastIndexOf("<") > h.lastIndexOf(">") ? `$${i}$` : `<!--$${i}$-->`; });
  t.innerHTML = h;
  const w = doc.createTreeWalker(t.content, 129);
  for (let n; (n = w.nextNode()); i++) {
    if (n.nodeType > 1) { if (n.data[0] === "$") parts.push({ _i: i, _h: parseInt(n.data.slice(1)) }); }
    else for (const { name, value } of [...n.attributes]) {
      const bits = value.split(/\$(\d+)\$/);
      if (bits[1]) {
        n.removeAttribute(name);
        const own = s[bits[1]].match(/([^\s=]+)=["']?[^"'=]*$/)[1];
        if (own === "key") t._k = bits[1]; else parts.push({ _i: i, _h: bits[1], _n: own, _b: bits });
      }
    }
  }
  t._p = parts;
  t._size = i;
  // The text before each hole, and what the string may hold there. 0: nothing, 1: an attribute, 2: a child.
  if (MODE === "html") t._str = s.map((x, i) => {
    const own = x.match(/\s([@.?][^\s=]+|key)=$/);
    if (own) return [x.slice(0, own.index), 0];
    if (parts.some((p) => p._h == i && !p._n)) return [x, 2, `<!--$${i}$-->`, />$/.test(x)];
    return i === s.length - 1 ? [x, 0] : x.endsWith("=") ? [x + '"', 1, '"'] : [x, 1, ""];
  });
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
const esc = (v) => String(v).replace(/[&<"]/g, (c) => `&#${c.charCodeAt()};`);
const simple = (v) => (typeof v === "string" && v) || typeof v === "number";
const many = (list) => {
  const t = template(list[0]._s), n = MODE === "clone" ? 100 : 1, big = doc.createDocumentFragment();
  if (MODE === "html") {
    const h = doc.createElement("template");
    h.innerHTML = list.map(({ _v }) => t._str.map(([x, kind, end, may], i) => x + (kind === 1 ? esc(_v[i] ?? "") + end : kind ? (may && simple(_v[i]) ? esc(_v[i]) : "") + end : "")).join("")).join("");
    big.append(doc.adoptNode(h.content));
  } else {
    if (!t._big) { t._big = doc.createElement("template"); t._big.innerHTML = t.innerHTML.repeat(n); }
    for (let i = 0; i < list.length; i += n) big.append(doc.importNode(t._big.content, true));
    for (let i = Math.ceil(list.length / n) * n; i > list.length; i--) big.lastChild.remove();
  }
  const w = doc.createTreeWalker(big, 129);
  let i = -1, at, row = big.firstChild;
  // First find every node, then fill: filling adds nodes.
  const items = list.map((r, k) => {
    const item = { _s: r._s, _a: row, _z: row, _k: r._v[t._k] ?? "$" + k };
    row = row.nextSibling;
    item._p = t._p.map((p) => { while (i < k * t._size + p._i) at = w.nextNode(), i++; return { ...p, _e: at, _o: [] }; });
    return item;
  });
  items.forEach((item, k) => {
    const { _v } = list[k];
    if (MODE === "html") for (const p of item._p) {
      const [, kind, , may] = t._str[p._h], v = _v[p._h];
      if (kind === 1 && !p._b[3] && !p._b[0] && !p._b[2]) p._l = v == null || v === false ? NaN : v;
      if (kind === 2 && may && simple(v)) { const n = p._e.previousSibling; p._o = [{ _k: "$0", _v: String(v), _a: n, _z: n }]; }
    }
    update(item, list[k]);
  });
  return [items, big];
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
  if (!p._o.length && Array.isArray(v) && v.length >= BULK && v.every((r) => r?._s && r._s === v[0]._s) && template(v[0]._s).content.childNodes.length < 2) {
    const [items, all] = many(v);
    if (new Set(items.map((x) => x._k)).size === items.length) { p._o = items; p._e.parentNode.insertBefore(all, p._e); return; }
  }
  const old = new Map(p._o.map((x) => [x._k, x])), all = [], stay = new Set();
  [v].flat(9).forEach((r, i) => {
    if (r == null || r === true || r === false) return;
    if (!r._s) r = { _v: String(r) };
    const k = r._v[r._s && template(r._s)._k] ?? "$" + i;
    let item = old.get(k);
    if (item && item._s === r._s) old.delete(k), stay.add(item), update(item, r); else (item = make(r))._k = k;
    all.push(item);
  });
  const was = p._o.filter((x) => stay.has(x) || !take(x));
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
