import { store, view } from "../../shared/store.js";
// jsx() makes real elements on every draw; the page then changes to match them. Plain render(), no virtual DOM.
const put = (e, name, v) => {
  if (name[0] === "o" && name[1] === "n") e[name.toLowerCase()] = v;
  else if (name in e) { if (e[name] !== v) e[name] = v; }
  else if (v == null || v === false) e.removeAttribute(name);
  else if (e.getAttribute(name) !== String(v)) e.setAttribute(name, v);
};
const add = (e, c) => { for (const x of [c].flat(9)) if (x != null && x !== true && x !== false) e.append(x); return e; };
export const jsx = (type, props, key) => {
  if (typeof type === "function") return type(props);
  const e = document.createElement(type);
  for (const k in props) k === "children" ? add(e, props[k]) : put(e, k, props[k]);
  e._p = props; e._k = key;
  return e;
};
export { jsx as jsxs };
export const Fragment = (props) => props.children;
const morph = (a, b) => {
  const kids = [...b.childNodes], want = new Set(kids.map((n) => n._k)), have = new Map();
  for (const n of [...a.childNodes]) { const k = n._k; if (k != null) want.has(k) && !have.has(k) ? have.set(k, n) : n.remove(); }
  let at = a.firstChild;
  for (const n of kids) {
    const k = n._k;
    let old = k != null ? have.get(k) : at && at._k == null && at.nodeName === n.nodeName && at;
    if (old && old.nodeName !== n.nodeName) old.remove(), old = 0;
    have.delete(k);
    if (!old) { a.insertBefore(n, at?.parentNode === a ? at : at = null); continue; }
    if (old === at) at = at.nextSibling;
    else if (at && at._k != null && old === at.nextSibling) at = old.nextSibling;
    else a.insertBefore(old, at);
    if (n._p) {
      for (const p in { ...old._p, ...n._p }) if (p !== "children") put(old, p, n._p[p]);
      old._p = n._p; morph(old, n);
    } else if (old.data !== n.data) old.data = n.data;
  }
  while (at) { const next = at.nextSibling; at.remove(); at = next; }
};
export const mount = (root, render) => view(root, () => morph(root, add(document.createDocumentFragment(), render())));
export { store };
