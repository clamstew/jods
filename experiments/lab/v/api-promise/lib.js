// Copy this file into your app. It is yours: read it, change it.
// store(object): plain reads and writes. mount(root, draw): shows html`...` and draws again after a change.

// ---- state ----
const draws = new Set(), proxies = new WeakMap(), originals = new WeakMap();
let waiting = false;

// After a write, every mounted view draws again, once, in a microtask.
const changed = () => {
  if (waiting) return;
  waiting = true;
  queueMicrotask(() => { waiting = false; draws.forEach((draw) => draw()); });
};

const plain = (value) => originals.get(value) || value;

const store = (value) => {
  if (!value || typeof value !== "object" || originals.has(value)) return value;
  // Only plain objects and lists. A Date, a Map or a DOM node stays what it is.
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return value;
  let proxy = proxies.get(value);
  if (!proxy) {
    proxy = new Proxy(value, {
      get: (target, key, self) => store(Reflect.get(target, key, self)),
      set(target, key, next, self) {
        if (typeof next?.then === "function") { // s.user = fetch(...): shows as { waiting, error, value }
          const value = target[key]?.value, mine = (target[key] = { waiting: true, error: null, value });
          const done = (then) => { if (target[key] === mine) self[key] = { waiting: false, error: null, ...then }; };
          next.then((value) => done({ value: plain(value) }), (error) => done({ value, error: error || new Error("failed") }));
        } else target[key] = plain(next);
        changed(); return true;
      },
      deleteProperty(target, key) { changed(); return delete target[key]; },
    });
    proxies.set(value, proxy);
    originals.set(proxy, value);
  }
  return proxy;
};

// ---- html ----
const HOLE = /§(\d+)§/, templates = new WeakMap();
class Template { constructor(strings, values) { this.strings = strings; this.values = values; } }
const html = (strings, ...values) => new Template(strings, values);

// Reads the markup once: which node, by number, has which hole.
const parse = (strings) => {
  let found = templates.get(strings);
  if (found) return found;
  const tag = document.createElement("template"), holes = [];
  let markup = strings[0], key;
  for (let i = 1; i < strings.length; i++) {
    const inTag = /<[^>]*$/.test(markup); // a value in class="..." or between two tags
    markup += (inTag ? `§${i - 1}§` : `<!--§${i - 1}§--><!---->`) + strings[i];
  }
  tag.innerHTML = markup;
  if (!tag.content.firstChild) tag.content.append("");
  const walk = document.createTreeWalker(tag.content, 129); // elements and comments
  for (let at = 0, node; (node = walk.nextNode()); at++) {
    if (node.data) { const hole = HOLE.exec(node.data); if (hole) holes.push({ at, kind: "", index: +hole[1] }); }
    for (const { name, value } of [...(node.attributes || [])]) {
      if (!HOLE.test(value)) continue;
      node.removeAttribute(name);
      const parts = value.split(HOLE), index = +parts[1]; // text, number, text, ...
      if (name === "key") { key = index; continue; }
      const kind = /[@?.]/.test(name[0]) ? name[0] : "a";
      // The browser makes names lowercase; the source has the real one.
      const real = strings[index].match(/([^\s"'=]+)\s*=\s*["']?[^"']*$/)[1];
      holes.push({ at, kind, index, name: kind === "a" ? real : real.slice(1), parts: value !== `§${index}§` && parts });
    }
  }
  holes.sort((a, b) => (a.kind === ".") - (b.kind === ".")); // .value of a <select> needs its options first
  templates.set(strings, (found = { content: tag.content, holes, key }));
  return found;
};

const create = (item) => {
  if (!(item instanceof Template)) { const text = document.createTextNode(item); return { first: text, last: text }; }
  const { content, holes } = parse(item.strings), copy = document.importNode(content, true), nodes = [];
  for (let walk = document.createTreeWalker(copy, 129), node; (node = walk.nextNode()); ) nodes.push(node);
  const view = { strings: item.strings, first: copy.firstChild, last: copy.lastChild, holes: holes.map((hole) => ({ ...hole, node: nodes[hole.at], end: nodes[hole.at + 1], views: [] })) };
  fill(view, item);
  return view;
};

const fill = (view, item) => {
  if (!view.holes) { if (view.first.data !== String(item)) view.first.data = item; return; }
  for (const hole of view.holes) {
    const { kind, name, node, parts } = hole, text = (v) => (v == null || v === false ? "" : v);
    const value = parts ? parts.map((part, i) => (i % 2 ? text(item.values[part]) : part)).join("") : item.values[hole.index];
    if (kind === ".") { if (node[name] !== value) node[name] = value; continue; } // also when a user typed in it
    if (!kind) { fillList(hole, value); continue; }
    if (kind === "@" && !hole.handler) node.addEventListener(name, (event) => hole.value?.call(node, event), (hole.handler = {}));
    if (hole.value === value) continue;
    hole.value = value;
    if (kind === "@") continue;
    if (value == null || value === false || (kind === "?" && !value)) node.removeAttribute(name);
    else node.setAttribute(name, value === true || kind === "?" ? "" : value);
  }
};

const move = ({ first, last }, before) => {
  for (let node = first, next; node; node = next) { next = node !== last && node.nextSibling; before ? before.before(node) : node.remove(); }
};

// Shows a value, a template or a list of them between two comments. A row with the same key keeps its nodes.
const fillList = (hole, value) => {
  const items = [value].flat(Infinity).filter((item) => item != null && typeof item !== "boolean"), old = new Map();
  hole.views.forEach((view, i) => old.set(view.key ?? "§" + i, view));
  const views = items.map((item, i) => {
    const key = item instanceof Template ? item.values[parse(item.strings).key] : undefined, name = key ?? "§" + i;
    const view = old.get(name), same = view && view.strings === item.strings;
    if (same) { old.delete(name); return view; }
    return { key, item };
  });
  old.forEach((view) => move(view)); // gone
  let node = hole.node.nextSibling;
  hole.views = views.map((view, i) => {
    if (view.first) fill(view, items[i]); else view = { ...create(view.item), key: view.key };
    if (view.first === node) node = view.last.nextSibling; else move(view, node);
    return view;
  });
  while (node !== hole.end) { const gone = node; node = node.nextSibling; gone.remove(); } // two rows had the same key
};

const mount = (root, draw) => {
  const hole = { node: document.createComment(""), end: document.createComment(""), views: [] };
  root.append(hole.node, hole.end);
  const run = () => { if (root.isConnected) fillList(hole, draw()); };
  draws.add(run);
  run();
  return () => draws.delete(run);
};
export { store, html, mount, fillList, parse, Template, draws };
