export { store, computed } from "../../shared/signals.js";
import { attr, child } from "../../shared/fine.js";
export { each, mount } from "../../shared/fine.js";
// jsx() makes the element at once. A child or property that is a function runs alone.
const add = (e, c) => {
  if (Array.isArray(c)) c.forEach((x) => add(e, x));
  else if (typeof c === "function") child(e.appendChild(document.createComment("")), c);
  else if (c != null && c !== true && c !== false) e.append(c);
};
export const jsx = (type, props) => {
  if (typeof type === "function") return type(props);
  const e = document.createElement(type);
  for (const k in props) k === "children" ? add(e, props[k]) : attr(e, /^on[A-Z]/.test(k) ? "@" + k.slice(2).toLowerCase() : k in e ? "." + k : k, props[k]);
  return e;
};
export { jsx as jsxs };
export const Fragment = (props) => { const f = document.createDocumentFragment(); add(f, props.children); return [...f.childNodes]; };
