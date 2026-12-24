import { store, view } from "../../shared/store.js";
// A row keeps one object: its last values. A node is looked up by its path, and only when its value changed.
const compiled = new WeakMap(), doc = document;
const html = (_s, ..._v) => ({ _s, _v });
const compile = (s) => {
  const t = doc.createElement("template"), parts = t._p = [];
  let h = s[0].trim() ? "" : "<!---->";
  s.forEach((x, i) => { h += x; if (i < s.length - 1) h += h.lastIndexOf("<") > h.lastIndexOf(">") ? `$${i}$` : `<!--$${i}$-->`; });
  t.innerHTML = h;
  const go = (list, path) => [...list].forEach((n, i) => {
    const at = [...path, i];
    if (n.nodeType > 1) {
      if (n.data[0] !== "$") return;
      const sole = path[0] >= 0 && list.length < 2;
      parts.push({ _h: parseInt(n.data.slice(1)), _at: sole ? path : at, _sole: sole });
      if (sole) n.remove(); else t._keep = 1; // what stands before other nodes moves them: such a row keeps its nodes
    } else {
      for (const { name, value } of [...n.attributes]) {
        const b = value.split(/\$(\d+)\$/), own = b[1] && s[b[1]].match(/([^\s=]+)=["']?[^"'=]*$/)[1];
        if (!own) continue;
        n.removeAttribute(name);
        if (own === "key") { t._k = b[1]; continue; }
        const p = { _h: b[1], _at: at, _n: own, _b: b[3] || b[0] || b[2] ? b : 0, handleEvent(e) { e.currentTarget._i._v[p._h]?.(e); } };
        parts.push(p);
      }
      go(n.childNodes, at);
    }
  });
  go(t.content.childNodes, []);
  return t;
};
const template = (s) => { let t = compiled.get(s); if (!t) compiled.set(s, t = compile(s)); return t; };
const find = (n, at) => { at.forEach((i, d) => { if (d) n = n.firstChild; while (i--) n = n.nextSibling; }); return n; };
const make = (r) => {
  if (!r._s) { const n = doc.createTextNode(r._v); return { _v: r._v, _a: n, _z: n, _f: n }; }
  const t = template(r._s), f = doc.importNode(t.content, true), item = { _s: r._s, _a: f.firstChild, _z: f.lastChild, _f: f, _v: [] };
  const nodes = t._p.map((p) => find(item._a, p._at));
  update(item, r, nodes);
  if (t._keep) item._n = nodes;
  return item;
};
const update = (item, r, fresh) => {
  const was = item._v, now = item._v = r._v;
  if (!r._s) { if (was !== now) item._a.data = now; return; }
  template(r._s)._p.forEach((p, k) => {
    const name = p._n, kind = name?.[0];
    if (!fresh && (kind === "@" || (p._b ? p._b.every((x, i) => !(i % 2) || was[x] === now[x]) : was[p._h] === now[p._h] && kind !== "."))) return;
    const e = (fresh || item._n)?.[k] || find(item._a, p._at), v = p._b ? p._b.map((x, i) => (i % 2 ? now[x] ?? "" : x)).join("") : now[p._h], rest = name?.slice(1);
    if (!name) children(e, v, p._sole && e);
    else if (kind === "@") e._i = item, e.addEventListener(rest, p);
    else if (kind === ".") { if (e[rest] !== v) e[rest] = v; }
    else kind === "?" ? e.toggleAttribute(rest, !!v) : v == null || v === false ? e.removeAttribute(name) : e.setAttribute(name, v);
  });
};
const take = (item) => {
  const range = doc.createRange();
  range.setStartBefore(item._a); range.setEndAfter(item._z);
  return range.extractContents();
};
/** `host` holds the list: the comment after it, or the element (`own`) when there is nothing else in it. */
const children = (host, v, own) => {
  if (own && !host._o) {
    const plain = typeof v !== "object" || !v;
    host.textContent = plain && v !== true && v !== false ? v : "";
    if (plain) return;
  }
  const before = host._o || [], old = new Map(before.map((x) => [x._k, x])), all = [], stay = new Set();
  [v].flat(9).forEach((r, i) => {
    if (r == null || r === true || r === false) return;
    if (!r._s) r = { _v: String(r) };
    const k = r._v[r._s && template(r._s)._k] ?? "$" + i;
    let item = old.get(k);
    if (item && item._s === r._s) old.delete(k), stay.add(item), update(item, r); else (item = make(r))._k = k;
    all.push(item);
  });
  const was = before.filter((x) => stay.has(x) || !take(x));
  let j = 0;
  for (const x of all) {
    while (was[j] && !stay.has(was[j])) j++;
    if (x === was[j]) j++;
    else if (was[j] && x === was[j + 1]) j += 2;
    else (own || host.parentNode).insertBefore(x._f || take(x), was[j] ? was[j]._a : own ? null : host);
    x._f = 0; stay.delete(x);
  }
  host._o = all;
};
const mount = (root, render) => { const end = root.appendChild(doc.createComment("")); view(root, () => children(end, render())); };
export { store, html, mount };
