export { store, computed as $computed } from "../../shared/signals.js";
export { attr as $attr, child as $child, each as $each, mount } from "../../shared/fine.js";
const doc = document;
export const $site = (h, _bind) => { const t = doc.createElement("template"); t.innerHTML = h; return { _f: t.content, _bind }; };
export const $row = (t, v) => { const f = doc.importNode(t._f, true), nodes = [...f.childNodes]; t._bind(f, v); return nodes; };
