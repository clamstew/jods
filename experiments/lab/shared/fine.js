// Holes that are functions run alone. html`...` returns its nodes, and render() runs once.
import { effect, scope, cleanup, store } from "./signals.js";
const compiled = new WeakMap(), doc = document;
const compile = (s) => {
  const t = doc.createElement("template"), parts = [];
  let h = "";
  s.forEach((x, i) => { h += x; if (i < s.length - 1) h += h.lastIndexOf("<") > h.lastIndexOf(">") ? `$${i}$` : `<!--$${i}$-->`; });
  t.innerHTML = h.trim();
  const w = doc.createTreeWalker(t.content, 129);
  for (let n, i = 0; (n = w.nextNode()); i++) {
    if (n.nodeType > 1) { if (n.data[0] === "$") parts.push({ _i: i, _h: parseInt(n.data.slice(1)) }); }
    else for (const { name, value } of [...n.attributes]) {
      const bits = value.split(/\$(\d+)\$/);
      if (bits[1]) n.removeAttribute(name), parts.push({ _i: i, _b: bits, _n: s[bits[1]].match(/([^\s=]+)=["']?[^"'=]*$/)[1] });
    }
  }
  t._p = parts;
  return t;
};
/** Runs now, and again on a change when `v` is a function. */
const bind = (v, set) => (typeof v === "function" ? effect(() => set(v())) : set(v));
export const attr = (e, name, v) => {
  const rest = name.slice(1);
  if (name[0] === "@") e.addEventListener(rest, v);
  else bind(v, (v) => {
    if (name[0] === ".") { if (e[rest] !== v) e[rest] = v; }
    else if (name[0] === "?") e.toggleAttribute(rest, !!v);
    else v == null || v === false ? e.removeAttribute(name) : e.setAttribute(name, v);
  });
};
/** `end`: the comment after the hole, or null when the hole is all there is in `parent`. */
export const child = (end, v, parent) => {
  let was = [];
  bind(v, (v) => {
    const all = [v].flat(9).filter((x) => x != null && x !== true && x !== false);
    if (was.length === 1 && all.length === 1 && was[0]._own && !all[0].nodeType) { was[0].data = all[0]; return; }
    const now = all.map((x) => { if (x.nodeType) return x; x = doc.createTextNode(x); x._own = 1; return x; }), want = new Set(now), stay = new Set();
    was = was.filter((n) => (want.has(n) ? stay.add(n) : n.remove()));
    let j = 0;
    for (const n of now) {
      while (was[j] && !stay.has(was[j])) j++;
      if (n === was[j]) j++;
      else if (was[j] && n === was[j + 1]) j += 2;
      else (parent || end.parentNode).insertBefore(n, was[j] || end);
      stay.delete(n);
    }
    was = now;
  });
};
export const html = (s, ...v) => {
  let t = compiled.get(s);
  if (!t) compiled.set(s, t = compile(s));
  const f = doc.importNode(t.content, true), w = doc.createTreeWalker(f, 129);
  let i = -1, n;
  const at = t._p.map((p) => { while (i < p._i) n = w.nextNode(), i++; return n; });
  t._p.forEach((p, k) => {
    const b = p._b;
    if (!b) child(at[k], v[p._h]);
    else attr(at[k], p._n, b[3] || b[0] || b[2] ? () => b.map((x, i) => (i % 2 ? (typeof v[x] === "function" ? v[x]() : v[x]) ?? "" : x)).join("") : v[b[1]]);
  });
  return [...f.childNodes];
};
/** `row` and `i` are functions, so a kept row can get another object or place. */
export const each = (list, key, draw) => {
  let rows = new Map();
  cleanup(() => rows.forEach((r) => r._stop()));
  return () => {
    const next = new Map();
    const nodes = list().map((v, i) => {
      const k = key(v);
      let r = rows.get(k);
      if (r) rows.delete(k), r._c.v = v, r._c.i = i;
      else { const c = store({ v, i }), [_n, _stop] = scope(() => draw(() => c.v, () => c.i)); r = { _c: c, _n, _stop }; }
      next.set(k, r);
      return r._n;
    });
    rows.forEach((r) => r._stop());
    rows = next;
    return nodes;
  };
};
export const mount = (root, render) => scope(() => root.append(...[render()].flat(9)));
