/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 */
// Tagged templates. Each call site is parsed once, then cloned. A hole in the content becomes one
// empty text node: it shows a text itself, and anything else stands in front of it.

import { arrange } from "jods-src/html/arrange";

// The plugin sets these: what no template of the app uses is left out.
declare const HAS: { svg: boolean; keys: boolean; inner: boolean; multi: boolean; field: boolean; upper: boolean; up: boolean; nodes: boolean; submit: boolean; value: boolean; checked: boolean; deps: boolean };
// plain: stores without proxies. Every element draws after every change then, so a drawing that shows nothing new must not touch
// a field: what someone typed there stays, as it does when jods does not draw at all.
declare const PLAIN: boolean;
let dirty: any, queue: any[] = []; // dirty: this drawing shows something new. queue: properties to set at its end
/** A property is set, but nothing new is shown. */
export let quiet: any = 0;

/** `Symbol.for("jods.render")` */
const jodsRender: unique symbol = Symbol.for("jods.render") as never;

/**
 * Anything can go into a template. An event handler needs no types:
 * `e => state.draft = e.target.value`.
 */
export type HtmlValue =
  | ((event: Event & { [key: string]: any; target: any; currentTarget: any }) => unknown)
  // The rest is `unknown`, spelled so that it keeps the type of `event`.
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  | {}
  | null
  | undefined
  | void;

export type HtmlResult = {
  readonly strings: any;
  readonly values: readonly unknown[];
  [jodsRender](root: ParentNode): void;
};

/** Where a value goes. */
type Part = {
  i: number; // i: the number of the value
  t: number; // t: 0 content, 1 attribute, 2 property, 3 boolean attribute, 4 event, 5 key of an element inside
  n?: string; // n: name of the attribute, property or event
  b?: string[] | string | false; // b: the texts around the values, when the attribute is more than one value
  at?: number[]; // at: the way down to its node, as child numbers
};
type Template = {
  root: Node; // root: is cloned for each use
  key: number; // key: the number of the value that is the key, or undefined
  parts: Part[];
  n: number; // n: how many values have a place. More of them only say that something is different
  up: boolean; // up: it has a component
};
/** What a hole shows, one by one: an Inst, a Text of ours, or { n } for a node of the app. */
type Shown = any;
/** The content of a hole, with the empty text node at its end. */
type Content = { end: Text; c: Shown[] };

const roots = new WeakMap<ParentNode, Inst>();
const pieces = new WeakMap<Node, Node[]>(); // pieces: what was in a fragment
const homes = new WeakMap<Node, Shown>(); // homes: where a node of the app is shown now
const busy = new Map<ParentNode, HtmlResult | 0>(); // busy: is drawing, and what came meanwhile

/** Only `html` makes these, so `instanceof` tells a real result from data that merely has `strings` and `values`. */
class Result {
  declare readonly strings: any;
  declare readonly values: readonly unknown[];
  k?: any;
  constructor(strings: any, values: readonly unknown[]) {
    this.strings = strings;
    this.values = values;
  }
  [jodsRender](root: ParentNode, force?: any): void {
    render(root, this, force);
  }
}
/**
 * What `render()` of an element returns. `null`, `undefined` and `false` show nothing.
 *
 * A render sets `.value` when the field shows something else, so keep what is typed in a store,
 * or a later render puts the old text back.
 *
 * ```ts
 * html`<ul>${notes.list.map(n => html`<li key=${n.id}>${n.text}</li>`)}</ul>
 *   <input .value=${note.text} @input=${e => note.text = e.target.value} />
 *   <button ?disabled=${!note.text} @click=${() => save(note)}>Save</button>`
 * ```
 */
export function html(strings: any, ...values: any[]): any {
  return new Result(strings, values);
}
export function $k(key: any, strings: any, ...values: any[]): any {
  const r = new Result(strings, values);
  r.k = key;
  return r;
}

/** The plugin writes one of these for each template. find: the nodes of its holes. set: puts values into them. */
export const $c = (s: string, find: (root: any) => any[], set: (at: any[], v: any, o: any, f: any, i: any) => void): any => ({ s, find, set, up: HAS.up && /<\w+-/.test(s) });
const rootOf = (t: any): Node => {
  if (t.root) return t.root;
  const e = document.createElement("template"), { content } = e;
  e.innerHTML = t.s;
  for (let w = document.createTreeWalker(content, 128), n = w.nextNode() as any, next; n; n = next) {
    next = w.nextNode();
    n.replaceWith(txt(""));
  }
  return (t.root = content);
};
const inSvg = (el: any): boolean => HAS.svg && el.namespaceURI?.endsWith("svg") && el.localName !== "foreignObject";
const keyOf = (v: any): any => (HAS.keys && v instanceof Result ? v.k ?? undefined : undefined);

/** After the nodes are found: an element may add children of its own then. */
const upgrade = (t: Template, root: Node): void => {
  if (!HAS.up || !t.up || !document.adoptNode) return;
  document.adoptNode(root);
  (customElements as any).initialize?.(root);
  customElements.upgrade(root);
};

/** One use of a template. */
class Inst {
  declare t: Template;
  declare s: string;
  declare k: any; // k: its key
  declare v: readonly any[]; // v: the values it shows
  declare root: any; // root: holds its nodes until they are on the page
  declare n: Node[]; // n: its own nodes, without what its holes show
  declare at: any[]; // at: the node of each part, or its Content
  constructor(result: HtmlResult, svg: boolean, top?: number) {
    const t = (this.t = result.strings as any), root: any = (this.root = rootOf(t).cloneNode(true));
    this.s = result.strings;
    if (HAS.keys) this.k = (result as any).k ?? undefined;
    this.v = [];
    // It needs a node to have a place among others.
    if (!top && !root.firstChild) root.append("");
    const own: Node[] = [];
    for (let n = root.firstChild; n; n = n.nextSibling) own.push(n);
    this.n = own.slice(); // a copy takes only the room it needs, and there is one per row
    this.at = t.find(root);
    upgrade(t, root);
    this.set(result.values, 1);
  }
  set(v: readonly any[], first?: number): void {
    const old = this.v;
    this.v = v;
    this.t.set(this.at, v, old, first, this);
  }
}
export const $on = (el: any, name: string, inst: any, i: number): void => el.addEventListener(name, (e: any) => call(inst.v[i], el, e));
export const $text = (el: any, x: any): void => {
  if (PLAIN) dirty = 1;
  el.data = x === true ? "" : text(x);
};
export const $kid = (at: any[], i: number, x: any, was: any): void => {
  if (PLAIN && (Object(x) !== x || Object(was) !== was)) dirty = 1;
  at[i] = content(at[i], x);
};
export const $attr = (el: any, n: string, x: any): void => {
  if (PLAIN) dirty = 1;
  if (x == null || (x === false && n[4] !== "-")) el.removeAttribute(n); // aria-
  else el.setAttribute(n, x === true && n[4] !== "-" ? "" : x);
};
export const $prop = (el: any, n: string, x: any, was: any, first: any): void => {
  if (PLAIN && !first) {
    if (!Object.is(x, was) && !(Object(x) === x && Object(was) === was)) dirty = 1;
    queue.push(el, n, x);
  } else if (el[n] !== x) {
    if (HAS.value && n === "value") setValue(el, x);
    else el[n] = x;
  }
};
/** `value=` of a field, and `?checked`: what it shows follows the store until someone types. */
export const $field = (el: any, x: any, was: any, first: any): void => {
  $attr(el, "value", x);
  if (!first && el.value !== "" + text(was)) return;
  if (el.localName === "textarea") el.defaultValue = text(x);
  if (el.value !== "" + text(x)) setValue(el, text(x));
};
export const $check = (el: any, n: string, x: any, was: any, first: any): void => {
  $attr(el, n, !!x);
  if (first || el[n] === !!was) el[n] = !!x;
};
/** Texts and values of one attribute */
export const $all = (...x: any[]): string => x.map(text).join("");
const txt = (v: any): Text => document.createTextNode(v);
const text = (v: any): any => (v == null || v === false ? "" : v);
const call = (fn: any, el: any, e: any): void => {
  // A form that does not say where or how to send would only load the page again.
  const by = HAS.submit && e.submitter;
  if (HAS.submit && by !== undefined && e.target == el && !["action", "method"].some((a) => el.hasAttribute(a) || by?.hasAttribute("form" + a))) e.preventDefault();
  fn.call(el, e);
};
const setValue = (el: any, value: any): void => {
  const old = el.value, { selectionStart: a, selectionEnd: b, selectionDirection: d } = el;
  el.value = value;
  // Not every input type has a selection. A caret at the end stays at the end.
  if (typeof old !== "string" || a == null || a === old.length || el.getRootNode().activeElement !== el) return;
  const now = el.value, move = (at: number): number => {
    if (now.startsWith(old.slice(0, at))) return at;
    if (now.endsWith(old.slice(at))) return now.length - old.length + at;
    let to = 0;
    for (let i = 0; i < at; i++) to += now.slice(to, to + 4).indexOf(old[i]) + 1 || 1;
    return to;
  };
  el.setSelectionRange?.(move(a), move(b), d);
};

/** The values of a hole, one by one. */
const flat = (v: any, out: any[]): any[] => {
  if (v == null || v === true || v === false) return out;
  if (Array.isArray(v)) v.forEach((x) => flat(x, out));
  else if (HAS.nodes && v.nodeType === 11) {
    if (v.firstChild) pieces.set(v, [...v.childNodes]);
    out.push(...(pieces.get(v) || []));
  } else out.push(v);
  return out;
};
const same = (c: Shown, v: any, k: any): any =>
  v instanceof Result ? c.s === v.strings && Object.is(c.k, k) : HAS.nodes && v.nodeType > 0 ? homes.get(v) === c && v.parentNode : c.data != null;
const update = (c: Shown, v: any): Shown => {
  if (c.s) c.set(v.values);
  else if (!c.n && c.data !== String(v)) (PLAIN && (dirty = 1)), (c.data = v);
  return c;
};
const first = (c: Shown): any => (c.s ? c.n[0] : c.n || c);
/** The nodes of `c` that are in `parent`: a component can take itself away. 1: all of them. Without `parent` it is new. */
const nodes = (c: Shown, fn: (n: any) => void, parent?: any): void => {
  const { n: own, root } = c;
  if (!c.s) {
    if (!own || homes.get(own) === c) fn(own || c); // another hole may have taken it since
  } else if (parent)
    for (const n of own) {
      for (const hole of c.at) if (hole.end === n) hole.c.forEach((x: Shown) => nodes(x, fn, parent));
      if (parent === 1 || n.parentNode === parent) fn(n);
    }
  else {
    // All at once: a component finds the rest of its row when it connects. An <svg> stays behind.
    if (HAS.svg && root.nodeType === 1) nodes(c, fn, root);
    else fn(root);
    c.root = 0;
  }
};
const make = (v: any, end: any): Shown => {
  if (v instanceof Result) return new Inst(v, inSvg(end.parentNode));
  if (!HAS.nodes || !(v.nodeType > 0)) return txt(v);
  const c = { n: v };
  homes.set(v, c);
  return c;
};
const content = (at: any, value: any): Text | Content => {
  let end = at.end || at;
  if (at === end) {
    if (value == null || typeof value !== "object") return (end.data = value === true ? "" : text(value)), at;
    end.data = "";
    at = { end, c: [] };
  }
  let list = flat(value, []), keys = list.map(keyOf), old = at.c, a = 0, b = old.length, d = list.length - b;
  const head: Shown[] = [], tail: Shown[] = [], parent = end.parentNode;
  // What is the same at the start and at the end stays where it is.
  while (a < b && a < b + d && same(old[a], list[a], keys[a])) head.push(update(old[a], list[a++]));
  while (a < b && a < b + d && keys[b + d - 1] != null && same(old[b - 1], list[b + d - 1], keys[b + d - 1])) tail.unshift(update(old[--b], list[b + d]));
  if (a === b && !d) return at;
  if (PLAIN) dirty = 1;
  for (; tail[0] && first(tail[0]).parentNode !== parent; b++) tail.shift(); // it took itself away
  if (tail[0]) end = first(tail[0]);
  old = old.slice(a, b);
  list = list.slice(a, b + d);
  keys = keys.slice(a, b + d);
  // Match first and take away what is left over before the rest is drawn: a node may go from an old row into a new one.
  const left = new Set(old), byKey = new Map<any, Shown>();
  for (const c of old) if (c.k != null && !byKey.has(c.k)) byKey.set(c.k, c);
  const match = list.map((v, i) => {
    const c = keys[i] == null ? old[i] : byKey.get(keys[i]);
    return left.has(c) && same(c, v, keys[i]) && left.delete(c) && c;
  });
  left.forEach((c) => nodes(c, (n) => n.remove(), 1)); // also a dialog that moved itself to the <body>
  const next = list.map((v, i) => (match[i] ? update(match[i], v) : make(v, end)));
  at.c = [...head, ...next, ...tail];
  arrange(parent, old, next, end, first, nodes);
  return at;
};

// A call from inside a drawing of the same root waits for it; the last one wins.
/** Shows `result` in `root`. The next call changes only what is different, so focus and typed text stay. */
export function render(root: ParentNode, result: HtmlResult, force: any = 1): void {
  if (!(result instanceof Result)) throw new TypeError("html`...` result required");
  // Rows that move or leave can run code that renders this container again. That waits for this one.
  if (busy.has(root)) return void busy.set(root, result);
  busy.set(root, 0);
  const before = PLAIN && [dirty, queue];
  if (PLAIN) (dirty = force), (queue = []);
  try {
    const at = roots.get(root);
    if (at?.s === result.strings && Object.is(at.k, keyOf(result)) && (at.n[0] ? at.n.every((n) => n.parentNode === root) : !root.firstChild)) {
      at.set(result.values);
      if (PLAIN) {
        const was = quiet;
        quiet = !dirty;
        for (let i = 0; i < queue.length; i += 3) {
          const [el, n, x] = queue.slice(i, i + 3);
          if ((!dirty && Object(x) !== x) || el[n] === x) continue;
          if (HAS.value && n === "value") setValue(el, x);
          else el[n] = x;
        }
        quiet = was;
      }
    }
    else {
      roots.delete(root);
      const i = new Inst(result, inSvg(root), 1);
      // A setter may have asked for another template meanwhile: do not show this one first.
      if ((busy.get(root) || result).strings === result.strings) {
        roots.set(root, i);
        root.replaceChildren(...i.root.childNodes);
        i.root = 0;
      }
    }
  } finally {
    if (PLAIN) [dirty, queue] = before as any;
    const next = busy.get(root);
    busy.delete(root);
    if (next) render(root, next);
  }
}
