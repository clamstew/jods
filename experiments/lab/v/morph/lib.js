import { store, view } from "../../shared/store.js";
// html`...` is a string. What a string cannot hold (functions, properties) waits in `box` under a number.
let box = [];
class Safe extends String {}
const esc = (v) => v instanceof Safe ? v : Array.isArray(v) ? v.map(esc).join("") : v == null || v === true || v === false ? "" : String(v).replace(/[&<"]/g, (c) => `&#${c.charCodeAt()};`);
const html = (s, ...vs) => {
  let h = s[0];
  vs.forEach((v, i) => {
    const [, kind, name] = h.match(/([@.?]?)([^\s=<>"']+)=$/) || [];
    if (kind === "?") h = h.slice(0, -2 - name.length) + (v ? name : "");
    else h += kind ? box.push(v) - 1 : name ? `"${esc(v)}"` : esc(v);
    h += s[i + 1];
  });
  return new Safe(h);
};
const attrs = (a, b) => {
  const events = {};
  for (const { name, value } of [...b.attributes]) {
    const rest = name.slice(1), v = box[value];
    if (name[0] === "@") events[rest] = v, listen(rest);
    else if (name[0] === ".") { if (a[rest] !== v) a[rest] = v; }
    else { if (a.getAttribute(name) !== value) a.setAttribute(name, value); continue; }
    if (a === b) a.removeAttribute(name);
  }
  if (a !== b) for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  a._events = events;
};
const fresh = (n) => { if (n.nodeType === 1) attrs(n, n), n.childNodes.forEach(fresh); return n; };
const key = (n) => n.getAttribute?.("key");
const morph = (a, b) => {
  const kids = [...b.childNodes], want = new Set(kids.map(key)), have = new Map();
  for (const n of [...a.childNodes]) { const k = key(n); if (k) want.has(k) && !have.has(k) ? have.set(k, n) : n.remove(); }
  let at = a.firstChild;
  for (const n of kids) {
    const k = key(n);
    let old = k ? have.get(k) : at && !key(at) && at.nodeName === n.nodeName && at;
    if (old && old.nodeName !== n.nodeName) old.remove(), old = 0;
    if (k) have.delete(k); // two rows with one key: the second is new
    if (!old) { a.insertBefore(fresh(n), at?.parentNode === a ? at : at = null); continue; }
    if (old === at) at = at.nextSibling;
    else if (at && key(at) && old === at.nextSibling) at = old.nextSibling; // `at` itself is wanted later
    else a.insertBefore(old, at);
    if (old.nodeType === 1) attrs(old, n), morph(old, n); else if (old.data !== n.data) old.data = n.data;
  }
  while (at) { const next = at.nextSibling; at.remove(); at = next; }
};
const types = new Set();
const listen = (type) => {
  if (types.has(type)) return; types.add(type);
  // On the way down, so focus and blur work too. Then from the target up, as if it bubbled.
  document.addEventListener(type, (e) => { for (let n = e.target; n && !e.cancelBubble; n = n.parentNode) n._events?.[type]?.call(n, e); }, true);
};
const mount = (root, render) => {
  let last;
  view(root, () => {
    box = [];
    const t = document.createElement("template");
    t.innerHTML = last = render();
    morph(root, t.content);
  });
};
export { store, html, mount };
