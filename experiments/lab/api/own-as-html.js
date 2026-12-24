// The copy-in html behind the names of jods/html, to run jods' own html tests on it.
import { html, fillList } from "../v/api-own/lib.js";
const holes = new WeakMap();
export { html };
export const render = (root, result) => {
  let hole = holes.get(root);
  if (!hole || hole.node.parentNode !== root) { holes.set(root, (hole = { node: document.createComment(""), end: document.createComment(""), views: [] })); root.replaceChildren(hole.node, hole.end); }
  fillList(hole, result);
};
