/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * Optional tagged-template HTML (`jods/html`).
 *
 * `html` returns `{ strings, values }`. `render(container, result)` mounts once
 * and updates drop zones in place when the same call-site `TemplateStringsArray`
 * is reused. Import from `jods/html` so unused apps pay 0 bytes elsewhere.
 */
// Tagged templates. Each call site is parsed once, then cloned. A hole in the content becomes one
// empty text node: it shows a text itself, and anything else stands in front of it.
import { G } from "../core/store/engine";
export { row } from "./row";

/** Runtime key is `Symbol.for("jods.render")`. */
const jodsRender: unique symbol = Symbol.for("jods.render") as never;

/**
 * Anything can go into a template. An event handler needs no types:
 * `(event) => (state.draft = event.target.value)`, `(event) => event.key`.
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
  readonly strings: TemplateStringsArray;
  readonly values: readonly unknown[];
  /** Mount or update this result into `root`. */
  [jodsRender](root: ParentNode): void;
};

/** Where a value goes. */
type Part = {
  i: number; // i: the number of the value
  t: number; // t: 0 content, 1 attribute, 2 property, 3 boolean attribute, 4 event, 5 key of an element inside
  el: string; // el: the mark of its node
  n?: string; // n: name of the attribute, property or event
  b?: string[] | false; // b: text and numbers of values in turns, when the attribute is more than one value
  at?: number[]; // at: the way down to its node, as child numbers
};
type Template = {
  root: Node; // root: is cloned for each use
  key: number; // key: the number of the value that is the key, or undefined
  parts: Part[];
  live: number[]; // live: the numbers of the values that may be a function to call: not an event, a property or a key
  up: boolean; // up: it has a component
};
/** What a hole shows, one by one: an Inst, a Text of ours, or { n } for a node of the app. */
type Shown = any;
/** The content of a hole, with the empty text node at its end. */
type Content = { end: Text; c: Shown[] };

const M = "j" + Math.random().toString(36).slice(2, 8), MARK = /*#__PURE__*/ new RegExp(M + "(\\d+)_", "g");
const templates = new WeakMap<TemplateStringsArray, Template[]>(); // [html, svg]
const roots = new WeakMap<ParentNode, Inst>();
const pieces = new WeakMap<Node, Node[]>(); // pieces: what was in a fragment
const homes = new WeakMap<Node, Shown>(); // homes: where a node of the app is shown now
const busy = new Map<ParentNode, HtmlResult | 0>(); // busy: is drawing, and what came meanwhile

/** Only `html` makes these, so `instanceof` tells a real result from data that merely has `strings` and `values`. */
class Result {
  declare readonly strings: TemplateStringsArray;
  declare readonly values: readonly unknown[];
  declare _c?: Shown;
  declare _x?: number;
  constructor(strings: TemplateStringsArray, values: readonly unknown[]) {
    this.strings = strings;
    this.values = values;
  }
  // Draws this where `old` is. False: `old` is not on the page, or there twice, or this has another template or key.
  _d(old: any): any {
    const c = old?._c;
    return c && c._v === old && !old._x && same(c, this, keyOf(this)) && update(c, this);
  }
  [jodsRender](root: ParentNode): void {
    render(root, this);
  }
}
/**
 * Tagged template that returns a lightweight `{ strings, values }` result.
 * Parsed once per call-site `TemplateStringsArray`.
 *
 * A render sets `.value` when the field shows something else, so keep what is
 * typed in a store, or a later render puts the old text back:
 *
 * ```ts
 * html`<input .value=${note.text} @input=${e => note.text = e.target.value} />`
 * ```
 */
export function html(strings: TemplateStringsArray, ...values: HtmlValue[]): HtmlResult {
  return new Result(strings, values);
}

const parse = (strings: TemplateStringsArray, svg: boolean): Template => {
  const t = document.createElement("template"), parts: Part[] = [], live: number[] = [], src = strings.reduce((a, b, i) => a + M + (i - 1) + "_" + b);
  let key: any, tags = 0, raw = 0;
  const code = src.replace(
    new RegExp(`<!--[^]*?-->|<[!?][^>]*>|<(/?[a-z][^\\s/>]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>|${M}(\\d+)_`, "gi"),
    (all: string, tag: string, attrs: string, hole: string, at: number): any => {
      if (at < raw || !(tag || hole)) return all.replace(MARK, "");
      if (hole) return live.push(+hole), parts.push({ i: +hole, t: 0, el: hole }), `<!--${M}${hole}-->`;
      if (tag[0] === "/") return all;
      if (/^(textarea|title|style|script)$/i.test(tag)) raw = src.toLowerCase().indexOf("</" + tag.toLowerCase(), at);
      const n = tags++;
      if (!attrs.includes(M)) return all;
      attrs = attrs.replace(/([^\s=]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]*))?/g, (a: string, name: string, value = ""): any => {
        if (name.includes(M)) throw new TypeError("html: a value cannot be an attribute name");
        if (!value.includes(M)) return a;
        const end = /^["']/.test(value) ? "" : /\/?$/.exec(value)![0], bits = value.replace(/^["']|["']$|\/$/g, "").split(MARK);
        const holes = bits.filter((_: string, i: number) => i % 2).map(Number);
        const whole = bits.join("") === "" + holes[0];
        // On the first element it is the key of the template. Further inside, a changed key makes the element again.
        if (/^key$/i.test(name) && holes.length < 2 && !n) return (key = holes[0]), end;
        const kind = /^key$/i.test(name) && whole ? 5 : ".?@".indexOf(name[0]) + 2; // 1 attribute, 2 property, 3 boolean, 4 event
        // `onclick=${() => remove(id)}` does nothing, as before. To call it here would remove every row.
        if ((kind === 1 && !/^on/i.test(name)) || kind === 3 || (name === ".value" && FIELD.test(tag))) live.push(...holes);
        parts.push({ i: holes[0], t: kind, el: "e" + n, n: kind > 1 ? name.slice(1) : name, b: !whole && bits });
        return end;
      });
      return `<${tag} ${M}=e${n}${attrs}>`;
    }
  );
  t.innerHTML = svg ? `<svg>${code}</svg>` : code;
  const root: any = svg ? t.content.firstChild : t.content, walk = document.createTreeWalker(root, 129), at: Record<string, any> = {};
  for (let node: any, next = walk.nextNode(); (node = next); ) {
    next = walk.nextNode();
    const el = node.nodeType === 1 ? node.getAttribute(M) : node.data.startsWith(M) && node.data.slice(M.length);
    if (el) at[el] = node;
    if (node.nodeType === 1) node.removeAttribute(M);
    else if (el) node.replaceWith((at[el] = txt("")));
  }
  // Where a part's node is: the way down from the root, as child numbers.
  for (const p of parts)
    for (let n = at[p.el]; n && n !== root; n = n.parentNode) (p.at ||= []).unshift([].indexOf.call(n.parentNode.childNodes, n as never));
  // What a hole shows stands in front of its text node, so a template never starts with a hole.
  if (parts.some((p) => !p.t && p.at?.length === 1 && !p.at[0])) {
    root.prepend("");
    for (const p of parts) if (p.at) p.at[0]++;
  }
  return { root, key, live, parts: parts.filter((p) => p.at), up: /<\w+-/.test(code) };
};
const template = (s: TemplateStringsArray, svg: boolean): Template => {
  let t = templates.get(s);
  if (!t) templates.set(s, (t = []));
  return (t[+svg] ||= parse(s, svg));
};
const inSvg = (el: any): boolean => el.namespaceURI?.endsWith("svg") && el.localName !== "foreignObject";
const keyOf = (v: any): any => (v instanceof Result ? v.values[template(v.strings, false).key] ?? undefined : undefined);

const find = (t: Template, root: Node): any[] =>
  t.parts.map((p) => p.at!.reduce((n: any, i) => {
    for (n = n.firstChild; i--; ) n = n.nextSibling;
    return n;
  }, root));
/** After the nodes are found: an element may add children of its own then. */
const upgrade = (t: Template, root: Node): void => {
  if (!t.up || !document.adoptNode) return;
  document.adoptNode(root);
  (customElements as any).initialize?.(root);
  customElements.upgrade(root);
};
/** What a person types into. */
const FIELD = /^(input|textarea|select)$/i;

/** One use of a template. */
class Inst {
  declare t: Template;
  declare root: any; // root: holds its nodes until they are on the page
  declare s: TemplateStringsArray;
  declare k: any; // k: its key
  declare v?: readonly any[]; // v: the values it shows
  declare w?: any; // w: watches its functions, see Live in jods/element
  declare a: any; // a, z: its first and its last node
  declare z: any;
  declare at: any[]; // at: the node of each part, or its Content
  declare n?: Node[]; // n: of the outermost one, its nodes at the start
  declare _v: any;
  constructor(result: HtmlResult, svg: boolean, top?: number) {
    const t = (this.t = template(result.strings, svg)), root: any = (this.root = t.root.cloneNode(true));
    this.s = result.strings;
    this.k = result.values[t.key] ?? undefined;
    this.a = root.firstChild;
    this.z = root.lastChild;
    this.at = find(t, root);
    upgrade(t, root);
    // Before the holes are filled: what they show may leave later, these nodes stay.
    if (top) this.n = [...root.childNodes];
    this.set(result.values);
  }
  // One listener for all its events, which calls the function of the last drawing.
  handleEvent(e: Event): void {
    const el = e.currentTarget;
    call(this.v![this.t.parts.find((p, i) => p.t === 4 && this.at[i] === el && p.n === e.type)!.i], el, e);
  }
  // alone: only what a function read has changed.
  set(v: readonly any[], alone?: any): void {
    const { cur } = G, { parts, live } = this.t, { w } = this, old = this.v || [], first = !this.v;
    let now: any;
    if (w) w.v = v;
    for (const i of live)
      if (typeof v[i] === "function") {
        // In an element it is drawn alone. Anywhere else whoever draws it has read what the functions read.
        if (cur?.e?._s && cur !== w) return cur.e._d(this, v);
        (now ||= [...v])[i] = v[i]();
      }
    if (now) {
      if (alone && now.every((x: any, i: number) => x === old[i])) return; // compare first: mostly nothing is different
      v = now;
    }
    const fresh = new Set<number>(), swaps: any[] = [];
    this.v = v;
    if (!first)
      parts.forEach(({ t, i: hole }, i) => {
        if (t !== 5 || fresh.has(i) || Object.is(v[hole], old[hole])) return;
        const was = this.at[i], at = find(this.t, this.t.root.cloneNode(true)), el = at[i];
        el.remove();
        upgrade(this.t, el);
        this.at.forEach((x, k) => {
          if (!was.contains(parts[k].t ? x : x.end || x)) return;
          this.at[k] = at[k];
          fresh.add(k);
        });
        for (const k of ["a", "z"] as const) if (this[k] === was) this[k] = el;
        this.n = this.n?.map((n) => (n === was ? el : n));
        swaps.push([was, el]);
      });
    // Properties go last: `.value` of a <select> needs its options.
    for (let late = 0; late < 2; late++)
      for (let i = 0; i < parts.length; i++) {
        const { t, b, i: hole } = parts[i], n = parts[i].n!, x = v[hole], el = this.at[i], field = t === 1 && n === "value" && FIELD.test(el.localName);
        const start = first || fresh.has(i), was = start ? undefined : old[hole];
        if (t === 5 || late !== +(t === 2 || field)) continue;
        if (late && !field) {
          if (el[n] === x) continue;
          if (n === "value") setValue(el, x);
          else el[n] = x;
        } else if (b) {
          if (start || b.some((h, i) => i % 2 && v[+h] !== old[+h])) el.setAttribute(n, b.map((s, i) => (i % 2 ? text(v[+s]) : s)).join(""));
        } else if (t === 4) {
          const is = typeof x === "function";
          if (is !== (typeof was === "function")) el[is ? "addEventListener" : "removeEventListener"](n, this);
        } else if (start || x !== was) {
          if (!t) this.at[i] = content(el, x);
          else if (x == null || x === false || (t > 2 && !x)) el.removeAttribute(n);
          else el.setAttribute(n, t > 2 || x === true ? "" : x);
          // What the field shows follows the store until someone types. It does again when the store has that text.
          if (field && (start || el.value === "" + text(was))) {
            if (el.localName === "textarea") el.defaultValue = text(x);
            if (el.value !== "" + text(x)) setValue(el, text(x));
          } else if ((n === "checked" || n === "selected") && t === 3 && (start || el[n] === !!was)) el[n] = !!x;
        }
      }
    // Now a component has its props before it is on the page.
    for (const [was, el] of swaps) was.replaceWith(el);
  }
}
const txt = (v: any): Text => document.createTextNode(v);
const text = (v: any): any => (v == null || v === false ? "" : v);
const call = (fn: any, el: any, e: any): void => {
  // A form that does not say where or how to send would only load the page again.
  const by = e.submitter;
  if (by !== undefined && e.target == el && !["action", "method"].some((a) => el.hasAttribute(a) || by?.hasAttribute("form" + a))) e.preventDefault();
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
  else if (v.nodeType === 11) {
    if (v.firstChild) pieces.set(v, [...v.childNodes]);
    out.push(...(pieces.get(v) || []));
  } else out.push(v);
  return out;
};
/** _v: what `c` shows. _c: where a result is shown, _x: in two places. */
const shows = (c: Shown, v: any): Shown => {
  if (v._c && v._c !== c) v._x = 1;
  return (c._v = v), (v._c = c);
};
const same = (c: Shown, v: any, k: any): any =>
  v instanceof Result ? c.s === v.strings && Object.is(c.k, k) : v.nodeType > 0 ? c.n === v && homes.get(v) === c && v.parentNode : c.data != null;
const update = (c: Shown, v: any): Shown => {
  if (c.s) {
    if (c._v === v) return c;
    c.set(v.values);
    shows(c, v);
  } else if (!c.n && c.data !== String(v)) c.data = v;
  return c;
};
const first = (c: Shown): any => c.a || c.n || c;
const last = (c: Shown): any => c.z || c.n || c;
const nodes = (c: Shown, fn: (n: any) => void): void => {
  if (c.n) return void (homes.get(c.n) === c && fn(c.n)); // another hole may have taken it since
  for (let n = first(c), next; n; n = next) {
    next = n === last(c) ? 0 : n.nextSibling;
    fn(n);
  }
};
const place = (c: Shown, before: any): void => {
  const p = before.parentNode, { root } = c;
  if (root) {
    if (root.nodeType === 1) before.before(...root.childNodes);
    else p.insertBefore(root, before);
    c.root = 0;
  }
  // moveBefore() keeps focus, frames and animations.
  else nodes(c, (n) => p[p.moveBefore && n.parentNode === p ? "moveBefore" : "insertBefore"](n, before));
};
const make = (v: any, end: any): Shown => {
  if (v instanceof Result) return shows(new Inst(v, inSvg(end.parentNode)), v);
  if (!(v.nodeType > 0)) return txt(v);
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
  left.forEach((c) => nodes(c, (n) => n.remove()));
  const now = old.filter((c: Shown) => !left.has(c)), moved = new Set(); // now: what is on the page, in its order
  const next = list.map((v, i) => (match[i] ? update(match[i], v) : make(v, end)));
  at.c = [...head, ...next, ...tail];
  // Without moveBefore() (Safari), a move would take the focus and close a phone's keyboard: move the others.
  const focus = !parent.moveBefore && parent.getRootNode().activeElement;
  const typing = (c: Shown): any => focus && !c.root && first(c).parentNode === parent && (() => { let is: any; nodes(c, (n) => (is ||= n.contains(focus))); return is; })();
  let p = 0;
  next.forEach((c, i) => {
    while (moved.has(now[p])) p++;
    const front = now[p];
    if (c === front) return p++;
    if (match[i]) {
      if (typing(c)) {
        const q = now.indexOf(c, p), rest = now.splice(p, q - p + 1, c).slice(0, -1).filter((x: Shown) => !moved.has(x)), to = last(c).nextSibling;
        rest.forEach((x: Shown) => place(x, to));
        now.splice(++p, 0, ...rest);
        return;
      }
      // Only one is in front, and it does not belong right behind this one: put that aside.
      if (now[p + 1] === c && next[i + 1] !== front && !typing(front)) {
        place(front, end);
        now.splice(p++, 1);
        now.push(front);
        return;
      }
      moved.add(c);
    }
    place(c, front ? first(front) : end);
  });
  return at;
};

/**
 * Shows `result` in `root`, or updates what is there when the same template is drawn again: nodes, focus
 * and what someone typed stay. A call from inside a drawing of the same root waits for it; the last one wins.
 */
export function render(root: ParentNode, result: HtmlResult): void {
  if (!(result instanceof Result)) throw new TypeError("html`...` result required");
  // Rows that move or leave can run code that renders this container again. That waits for this one.
  if (busy.has(root)) return void busy.set(root, result);
  busy.set(root, 0);
  // Another place than the root of the element can leave the page and come back. The element draws that itself.
  const { cur } = G, e = cur?.e;
  if (e && e.root !== root) cur.e = 0;
  try {
    const at = roots.get(root);
    if (at?.s === result.strings && Object.is(at.k, keyOf(result)) && (at.n![0] ? at.n!.every((n) => n.parentNode === root) : !root.firstChild)) at.set(result.values);
    else {
      roots.delete(root);
      const i = new Inst(result, inSvg(root), 1), n = [...i.root.childNodes];
      // A setter may have asked for another template meanwhile: do not show this one first.
      if ((busy.get(root) || result).strings === result.strings) {
        roots.set(root, i);
        root.replaceChildren(...n);
        i.root = 0;
      }
    }
  } finally {
    if (e) cur.e = e;
    const next = busy.get(root);
    busy.delete(root);
    if (next) render(root, next);
  }
}
