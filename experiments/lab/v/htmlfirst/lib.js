import { store, view } from "../../shared/store.js";
// The page holds <template> elements with {expressions}. Nothing of the page is written in JavaScript.
// each="row, i in list" with key="row.id", if="..."; @click, ?hidden, .value as in html`...`.
const code = new Map(), doc = document;
/** The text as a function of the names in scope. `with` needs a page without a strict script-src. */
const read = (text) => {
  let f = code.get(text);
  if (!f) code.set(text, f = new Function("$", "event", `with($){return (${text})}`));
  return f;
};
const holes = (text) => {
  const bits = text.split(/\{([^{}]*)\}/).map((b, i) => (i % 2 ? read(b) : b));
  return bits[1] && ((s) => (bits.length === 3 && !bits[0] && !bits[2] ? bits[1](s) : bits.map((b, i) => (i % 2 ? show(b(s)) : b)).join("")));
};
const show = (v) => (v == null || v === true || v === false ? "" : v);
/** Makes a copy of `from` in `into` and returns what has to run after a change. */
const copy = (from, into, scope, runs) => {
  for (const n of from.childNodes) {
    if (n.nodeType === 1) {
      const loop = n.getAttribute("each"), when = n.getAttribute("if");
      if (loop || when) runs.push(list(n, loop, when, into.appendChild(doc.createComment("")), scope));
      else element(n, into, scope, runs);
    } else {
      const c = into.appendChild(n.cloneNode()), f = holes(n.data);
      if (f) runs.push(() => { const v = show(f(scope)) + ""; if (c.data !== v) c.data = v; });
    }
  }
  return runs;
};
const element = (n, into, scope, runs) => {
  const e = n.cloneNode();
  for (const { name, value } of n.attributes) {
    const rest = name.slice(1), kind = name[0];
    if (/^(each|if|key)$/.test(name)) { e.removeAttribute(name); continue; }
    const f = kind === "@" ? read(value.replace(/^\{|\}$/g, "")) : holes(value);
    if (!f) continue;
    e.removeAttribute(name);
    if (kind === "@") e.addEventListener(rest, (x) => f(scope, x));
    else runs.push(() => {
      const v = f(scope);
      if (kind === ".") { if (e[rest] !== v) e[rest] = v; }
      else if (kind === "?") e.toggleAttribute(rest, !!v);
      else if (v == null || v === false) e.removeAttribute(name);
      else if (e.getAttribute(name) !== v + "") e.setAttribute(name, v);
    });
  }
  into.appendChild(e);
  copy(n, e, scope, runs);
  return e;
};
const list = (n, loop, when, end, scope) => {
  const [, item, index = "$i", from] = loop?.match(/^\s*(\w+)\s*(?:,\s*(\w+))?\s+in\s+(.*)$/s) || [], key = n.getAttribute("key");
  let rows = new Map(), was = [];
  return () => {
    const next = new Map(), stay = new Set();
    (loop ? read(from)(scope) : read(when)(scope) ? [0] : []).forEach((v, i) => {
      // A row's own names on top of the names around it.
      const own = Object.create(scope); if (loop) own[item] = v, own[index] = i;
      let k = key ? read(key)(own) : i;
      if (next.has(k)) k = "$" + i;
      let r = rows.get(k);
      if (r) { Object.assign(r._scope, own); stay.add(r._e); } else { const runs = [], f = doc.createDocumentFragment(); r = { _scope: own, _runs: runs, _e: element(n, f, own, runs) }; }
      next.set(k, r); r._runs.forEach((f) => f());
    });
    was = was.filter((e) => stay.has(e) || e.remove());
    let j = 0;
    const now = [...next.values()].map((r) => r._e);
    for (const e of now) {
      while (was[j] && !stay.has(was[j])) j++;
      if (e === was[j]) j++;
      else if (was[j] && e === was[j + 1]) j += 2;
      else end.parentNode.insertBefore(e, was[j] || end);
      stay.delete(e);
    }
    rows = next; was = now;
  };
};
/** Draws the <template id> with the names in `scope`; getters in it are computed values. */
const mount = (root, id, scope) => {
  const runs = copy(doc.getElementById(id).content, root, scope, []);
  view(root, () => runs.forEach((f) => f()));
};
export { store, mount };
