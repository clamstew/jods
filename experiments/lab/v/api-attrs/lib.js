import { store } from "jods"; import { watch } from "../api-app/lib.js";
const made = new Map();
/** Text of an attribute to a function. Names are looked up in the row, then in the state, then in the page. */
const read = (code) => { let fn = made.get(code); if (!fn) made.set(code, (fn = new Function("s", "v", "$event", `with(s)with(v)return(${code})`))); return fn; };
/** Collects what to update in `el`, for the names in `v`. */
const bind = (el, s, v, jobs) => {
  const list = el.getAttribute?.("x-for"), test = el.getAttribute?.("x-if");
  if (list || test) {
    const anchor = document.createComment(""); el.before(anchor); el.remove(); el.removeAttribute("x-for"); if (!list) el.removeAttribute("x-if");
    const [, name, at = "$i", items] = list ? /^\s*(\w+)(?:\s*,\s*(\w+))?\s+of\s+([^]+)$/.exec(list) : [0, "$", , 0], get = read(items || `(${test})?[0]:[]`), key = read(el.getAttribute(":key") || (list ? at : "0"));
    el.removeAttribute(":key"); let rows = new Map();
    jobs.push(() => {
      const next = new Map(), all = get(s, v), order = all.map((item, i) => {
        const names = { ...v, [name]: item, [at]: i, $list: all }, id = key(s, names); let row = rows.get(id);
        if (row) Object.assign(row.names, names); else { row = { names, jobs: [], node: el.cloneNode(true) }; const box = document.createDocumentFragment(); box.append(row.node); bind(row.node, s, names, row.jobs); row.node = [...box.childNodes]; }
        next.set(id, row); return row;
      });
      rows.forEach((row, id) => { if (!next.has(id)) row.node.forEach((n) => n.remove()); }); rows = next;
      let node = anchor;
      for (const row of order) { if (node.nextSibling !== row.node[0]) node.after(...row.node); node = row.node.at(-1); row.jobs.forEach((job) => job()); }
    });
    return;
  }
  for (const { name, value } of [...(el.attributes || [])]) {
    const kind = name[0], rest = name.slice(1);
    if (name !== "x-text" && !":.@".includes(kind)) continue;
    el.removeAttribute(name); const get = read(value);
    if (kind === "@") { el.addEventListener(rest, (event) => get(s, v, event)); continue; }
    if (el.localName === "template") { const text = document.createTextNode(""); el.replaceWith(text); jobs.push(() => { const x = get(s, v) ?? ""; if (text.data !== String(x)) text.data = x; }); return; }
    const put = kind === "x" ? "textContent" : kind === "." && rest; let old;
    jobs.push(() => { let x = get(s, v); if (put) { if (kind === "x") x = String(x ?? ""); if (el[put] !== x) el[put] = x; } else if (x !== old) { old = x; x == null || x === false ? el.removeAttribute(rest) : el.setAttribute(rest, x === true ? "" : x); } });
  }
  [...el.childNodes].forEach((node) => bind(node, s, v, jobs));
};
/** <div x-state="{ count: 0 }">: that text is the state of this part of the page. */
export const start = (root, state = Function("return(" + root.getAttribute("x-state") + ")")()) => { const s = store(state), jobs = []; root.removeAttribute?.("x-state"); bind(root, s, {}, jobs); watch(() => jobs.forEach((job) => job())); return (root.state = s); };
document.querySelectorAll("[x-state]").forEach((root) => start(root));
