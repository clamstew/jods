import { store, html, mount, fillList, parse, Template, draws } from "../api-own/lib.js";
const odd = (what) => { throw new Error("wake: the page has another " + what); };
/** One value of a list hole and the nodes the server made for it. */
const adopt = (item, node) => {
  if (!(item instanceof Template)) {
    if (node.nodeType !== 3) { const text = document.createTextNode(""); node.before(text); node = text; }
    if (node.nextSibling?.data !== ",") odd("text");
    node.nextSibling.remove();
    return { first: node, last: node };
  }
  const { content, holes, key } = parse(item.strings), nodes = [], lists = [], first = node; let last;
  const pair = (made, real) => { // walks the template and the page side by side
    for (; made; made = made.nextSibling) {
      if (made.nodeType !== real?.nodeType || made.localName !== real.localName) odd(real ? "<" + (real.localName || real.nodeName) + ">" : "end");
      if (made.nodeType !== 3) {
        const at = nodes.push(real) - 1, hole = made.nodeType === 8 && /^§(\d+)§$/.exec(made.data);
        if (made.nodeType === 1) { if (made.localName !== "textarea" || made.firstChild) pair(made.firstChild, real.firstChild); }
        else if (hole) {
          real = real.nextSibling;
          lists[at] = [item.values[hole[1]]].flat(Infinity).filter((v) => v != null && typeof v !== "boolean").map((v) => { const view = adopt(v, real); real = view.last.nextSibling; return view; });
          if (real?.data !== "]") odd("list");
          nodes.push(real); made = made.nextSibling;
        }
      }
      last = real; real = real.nextSibling;
    }
  };
  pair(content.firstChild, node);
  return { first, last, strings: item.strings, key: item.values[key], holes: holes.map((hole) => ({ ...hole, node: nodes[hole.at], end: nodes[hole.at + 1], views: lists[hole.at] || [] })) };
};
/** Takes over what the server drew. When the page is not what `draw` gives, it draws again and says so. */
export const wake = (root, draw) => {
  const node = root.firstChild; let hole;
  try {
    const views = []; let at = node.nextSibling;
    for (const item of [draw()].flat(Infinity)) { views.push(adopt(item, at)); at = views.at(-1).last.nextSibling; }
    if (at !== root.lastChild) odd("end");
    hole = { node, end: at, views };
  } catch (error) { console.warn(error.message); root.replaceChildren(); return mount(root, draw); }
  const run = () => { if (root.isConnected) fillList(hole, draw()); };
  draws.add(run); run();
  return () => draws.delete(run);
};
export { store, html, mount };
