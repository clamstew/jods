/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * Shared template/DOM runtime for `jods/html` and `jods/html/hydrate`.
 */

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
  readonly strings: TemplateStringsArray;
  readonly values: readonly unknown[];
  [jodsRender](root: ParentNode): void;
};

/** Template result shape used by mount and the in-flight render map. */
type HtmlInput = {
  readonly strings: TemplateStringsArray;
  readonly values: readonly unknown[];
};

/**
 * What `html` returns. Only `html` makes these, so `instanceof` tells a real
 * result from data that merely has `strings` and `values` (parsed JSON).
 * Client and hydrate each add `[jods.render]` on a subclass.
 */
export class Result {
  constructor(
    readonly strings: TemplateStringsArray,
    readonly values: readonly unknown[]
  ) {}
}

export type AttrPart = {
  t: 1 | 2 | 3 | 4; // t: 1 attr, 2 bool, 3 prop, 4 event
  i: number; // i: template value index
  nm: string; // nm: attribute name
  el: number; // el: element index
  o: number[]; // o: hole indexes
  sg: string[]; // sg: string segments
  w: boolean; // w: the hole is the whole attribute value
};

type ChildPart = {
  t: 0; // t: part kind (child)
  i: number; // i: template value index
};

type TplPart = AttrPart | ChildPart;

export type Compiled = {
  e?: boolean; // e: has a component, so values are set before its nodes go into the page
  mk: string; // mk: markup
  ps: TplPart[]; // ps: parts
  tp?: (Proto | undefined)[]; // tp: parsed call site, [html, svg]
  k?: number; // k: template value index of the root element's `key`
};

export type Slot =
  | { k: 0; n: Text } // k: slot kind; n: DOM node
  | { k: 1; n: Node }
  | { k: 2; inst: Inst }; // inst: nested template instance

export type PartInst = {
  t: number; // t: part kind
  i: number; // i: template value index
  c: AttrPart; // c: compiled part (name, holes, sg, whole)
  pr: unknown; // pr: previous value
  el?: Element; // el: bound element (attribute, property, event parts)
  h?: EventListener | null; // h: handler
  handleEvent: (e: Event) => void;
  a?: Comment; // a, z: child part markers
  z?: Comment;
  s: Slot[]; // s: slots
};

export type Inst = {
  st: TemplateStringsArray; // st: strings
  n: Node[]; // n: nodes
  ps: PartInst[]; // ps: parts
  k?: unknown; // k: root key
  u?: Map<Node, PartInst>; // u: start marker to part, for holes at the root
};

/** X.c / X.n: mutable commit + nest hooks (client may replace). */
export const X: any = {};

const SVG_NS = "http://www.w3.org/2000/svg";
const M = "j" + Math.random().toString(36).slice(2, 8); // M: marker prefix
const MARK = "data-" + M; // MARK: marker attribute
const START = M + "#"; // START: start comment prefix
const END = "/" + START; // END: end comment prefix
const MARKER = new RegExp("^(/?)" + START + "(\\d+)$"); // MARKER: a start or end comment
const NO_VAL = {}; // NO_VAL: no previous value
const compiled = new WeakMap<TemplateStringsArray, Compiled>();
const views = new WeakMap<Node, Inst>();
const fragNodes = new WeakMap<Node, Node[]>();
const homes = new WeakMap<Node, Slot>(); // homes: slot that last placed an app's own node
const busy = new Map<ParentNode, HtmlInput | 0>(); // busy: containers in a render, and what to draw after it

const isSkip = (v: unknown) =>
  v == null || v === true || v === false;

/** Parse static markup + drop zones once per call-site strings. */
function compile(strings: TemplateStringsArray): Compiled {
  const parts: TplPart[] = [];
  let key: number | undefined; // key: root `key` value index
  let markup = "";
  // 0 text, 1 tag name, 2 attr name, 3 space after attr name (maybe '='),
  // 4 after '=', 5 unquoted value, 6 quoted value
  let st = 0; // st: lexer state
  let until = ""; // until: end of the comment, <!...>, <?...> or raw text we are in
  let tags = 0; // tags: elements opened so far
  let tag = "";
  let mark = ""; // mark: marker attribute, once the tag has a bound attribute
  let attrName = "";
  let quote = "";
  let pending = ""; // pending: source of the current attribute
  let holes: number[] = [];
  let sg = [""]; // sg: string segments

  const finishAttr = () => {
    if (!holes.length) {
      markup += pending;
    } else if (/^key$/i.test(attrName) && holes.length < 2 && tags < 2) {
      // `key=${id}` on the template's first element is identity, not markup.
      key = holes[0];
    } else {
      if (!attrName) throw new TypeError("html: a value cannot be an attribute name");
      mark = " " + MARK + '="' + tags + '"';
      // 1 attribute, 2 boolean (?), 3 property (.), 4 event (@)
      const t = ("?.@".indexOf(attrName[0]) + 2) as 1 | 2 | 3 | 4;
      parts.push({
        t,
        i: holes[0],
        nm: t > 1 ? attrName.slice(1) : attrName,
        el: tags,
        o: holes,
        sg,
        w: holes.length < 2 && !sg.join(""),
      });
    }
    holes = [];
    sg = [""];
    attrName = pending = "";
    st = 2;
  };

  for (let s = 0; s < strings.length; s++) {
    const str = strings[s];
    if (s) {
      // The hole in front of this string. In a comment it is ignored.
      if (st > 1) {
        if (st < 6) st = 5;
        holes.push(s - 1);
        sg.push("");
      } else if (!st && (!until || until[1] == "/")) {
        parts.push({ t: 0, i: s - 1 });
        markup += "<!--" + START + (s - 1) + "--><!--" + END + (s - 1) + "-->";
      }
    }
    for (let i = 0; i < str.length; i++) {
      const c = str[i];
      const next = str.charAt(i + 1);
      const space = c <= " ";
      if (!st) {
        markup += c;
        if (until) {
          if (markup.slice(-until.length).toLowerCase() == until) until = "";
        } else if (c == "<") {
          if (/[!?]/.test(next)) until = str.startsWith("!--", i + 1) ? "-->" : ">";
          else if (/[a-z/]/i.test(next)) {
            st = 1;
            tag = "";
            if (next != "/") tags++;
          }
        }
      } else if (st == 6) {
        pending += c;
        if (c == quote) finishAttr();
        else sg[sg.length - 1] += c;
      } else if (c == ">" || (c == "/" && next == ">")) {
        if (st > 1) finishAttr();
        markup += mark + c;
        mark = "";
        st = +(c == "/");
        if (st) tag = "";
        else if (/^(textarea|title|style|script)$/i.test(tag)) until = "</" + tag.toLowerCase() + ">";
      } else if (st < 2) {
        markup += c;
        if (space && tag[0] != "/") {
          st = 2;
          pending = c;
        } else tag += c;
      } else {
        if (st == 3 && !space && c != "=") finishAttr();
        pending += c;
        if (space) {
          if (st > 4) finishAttr();
          else if (st < 3 && attrName) st = 3;
        } else if (st < 4) {
          if (c == "=") st = 4;
          else attrName += c;
        } else if (st < 5 && /["']/.test(c)) {
          quote = c;
          st = 6;
        } else {
          st = 5;
          sg[sg.length - 1] += c;
        }
      }
    }
  }

  return { mk: markup, ps: parts, k: key };
}

function getCompiled(strings: TemplateStringsArray): Compiled {
  let c = compiled.get(strings);
  if (!c) compiled.set(strings, (c = compile(strings)));
  return c;
}

function isSvgContext(node: Node | null | undefined): boolean {
  const el = node as Element;
  return (
    !!el &&
    el.namespaceURI == SVG_NS &&
    el.localName != "foreignObject"
  );
}

/** A parsed call site: the node to clone and where each part's nodes sit. */
export type Proto = {
  root: Node;
  at: number[]; // at: two node indexes per part (element, or start and end)
  n: number; // n: nodes to visit to reach the last index
};

/**
 * Walk elements and comments under `root` in document order. One walker per
 * root: linkedom, which many tests run on, cannot move a walker to a new root.
 */
export const walkFrom = (root: Node) => document.createTreeWalker(root, 129);

/**
 * Parse a call site's markup once and record each part's node by its position
 * in document order, so an instance finds its nodes without reading markers.
 */
function parse(c: Compiled, svg: boolean): Proto {
  const t = document.createElement("template");
  // In an SVG parent the markup is parsed inside an <svg>, so its nodes are SVG nodes.
  t.innerHTML = svg ? "<svg>" + c.mk + "</svg>" : c.mk;
  const root = svg ? t.content.firstChild! : t.content;
  const els: number[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  const w = walkFrom(root);
  let node: Node | null;
  let n = 0;
  for (; (node = w.nextNode()); n++) {
    if (node.nodeType == 1) {
      const mark = (node as Element).getAttribute(MARK);
      if (mark != null) {
        els[+mark] = n;
        (node as Element).removeAttribute(MARK);
      }
    } else {
      // The first start and the first end after it win.
      const m = MARKER.exec((node as Comment).data);
      if (m) {
        if (!m[1]) starts[+m[2]] ??= n;
        else if (starts[+m[2]] != null) ends[+m[2]] ??= n;
      }
    }
  }
  const at: number[] = [];
  for (const part of c.ps) {
    // A hole in raw text or inside <template> has no nodes: index n finds none.
    at.push((part.t ? els[part.el] : starts[part.i]) ?? n, ends[part.i] ?? n);
  }
  return { root, at, n };
}

/**
 * Clone a parsed call site, bind its parts, set its values, and hand the nodes
 * to `insert`.
 *
 * With a component in the markup, values come before `insert`, so its first
 * render already has its props. Other templates go into the page first.
 */
function mountInst(
  result: HtmlInput,
  svg: boolean,
  insert: (nodes: Node[], inst: Inst) => void
): Inst {
  const c = getCompiled(result.strings);
  const cache = (c.tp ||= []);
  const proto = (cache[+svg] ||= parse(c, svg));
  const root = proto.root.cloneNode(true);
  const found: (Node | null)[] = []; // found: clone nodes by position
  const w = walkFrom(root);
  for (let n = 0; n < proto.n; n++) found.push(w.nextNode());
  const at = proto.at;
  const parts: PartInst[] = [];
  const nodes = Array.from(root.childNodes);
  let tops: Map<Node, PartInst> | undefined;
  for (let p = 0; p < c.ps.length; p++) {
    const part = c.ps[p];
    const node = found[at[p * 2]];
    const inst: PartInst = {
      t: part.t,
      i: part.i,
      c: part as AttrPart,
      pr: NO_VAL,
      el: node as Element,
      a: node as Comment,
      z: found[at[p * 2 + 1]] as Comment,
      s: [],
      handleEvent: onEvent,
    };
    parts.push(inst);
    // A child hole at the template's root: its content sits between root nodes.
    if (!part.t && nodes.includes(node as ChildNode)) {
      (tops ||= new Map()).set(node!, inst);
    }
  }
  const inst: Inst = { st: result.strings, n: nodes, ps: parts, u: tops, k: result.values[c.k!] };
  const early = (c.e ??= /<\w+-/.test(c.mk));
  if (early) {
    // Upgrade after the nodes are found: an element may add children of its
    // own as soon as it is upgraded. linkedom upgrades in cloneNode() instead.
    if (document.adoptNode) {
      document.adoptNode(root);
      (customElements as any).initialize?.(root); // or Chrome skips <foreignObject>
      customElements.upgrade(root);
    }
    commitInst(inst, result.values);
  }
  // An SVG template may be parsed inside an <svg>, which stays behind. Its
  // children are read now: a hole at the root may have added some.
  insert((early ? (svg ? Array.from(root.childNodes) : [root]) : nodes) as Node[], inst);
  if (!early) commitInst(inst, result.values);
  return inst;
}

/** By shape, so it works for nodes of another window and without a global `Node`. */
const isNode = (v: any): v is Node => v.nodeType > 0;

function flatten(v: unknown, out: unknown[]): void {
  if (isSkip(v)) return;
  if (Array.isArray(v)) {
    return v.forEach((item) => flatten(item, out));
  }
  if (isNode(v) && v.nodeType == 11) {
    let tracked = fragNodes.get(v);
    if (v.childNodes.length) {
      tracked = Array.from(v.childNodes);
      fragNodes.set(v, tracked);
    }
    return tracked?.forEach((node) => out.push(node));
  }
  out.push(v);
}

function isHtmlResult(v: unknown): v is HtmlResult {
  return v instanceof Result;
}

/** Root `key` of an html result, or undefined when it has none. */
function keyOf(v: unknown): unknown {
  return isHtmlResult(v) ? v.values[getCompiled(v.strings).k!] : undefined;
}

/**
 * Call `fn` with each of a slot's nodes, in order. A hole at the root of a
 * nested template keeps its content between two of the instance's own nodes,
 * so that content counts as the slot's nodes too.
 */
function eachNode(slot: Slot, fn: (node: Node) => void): void {
  if (slot.k != 2) {
    // A node that another hole has taken since is not this slot's any more.
    if (!slot.k || homes.get(slot.n) == slot) fn(slot.n);
    return;
  }
  const inst = slot.inst;
  for (const node of inst.n) {
    fn(node);
    inst.u?.get(node)?.s.forEach((inner) => eachNode(inner, fn));
  }
}

function commitChild(part: PartInst, value: unknown): void {
  const { a: start, z: end } = part;
  const parent = start?.parentNode;
  if (!parent || !end) return;
  const prev = part.s;
  if (typeof value != "object" && (prev[0] as any)?.k == 0 && prev.length < 2) {
    const n = (prev[0] as any).n as Text;
    if (isSkip(value)) {
      n.remove();
      part.s = [];
    } else {
      const text = "" + value;
      if (n.data != text) n.data = text;
    }
    return;
  }
  const items: unknown[] = [];
  flatten(value, items);
  const svg = isSvgContext(parent);

  // Match first and drop unused slots before committing, so a node that moves
  // from an old slot into a new template is not removed from its new home.
  const keyed = new Map<unknown, Slot>(); // keyed: previous slots by key
  const unused = new Set(prev);
  for (const slot of prev) {
    const k = (slot as any).inst?.k;
    if (!keyed.has(k)) keyed.set(k, slot);
  }
  const match = items.map((item: any, i) => {
    const key = keyOf(item);
    const slot: any = key == null ? prev[i] : keyed.get(key);
    // Unkeyed items match by position, and never take over a keyed slot.
    if (
      unused.has(slot) &&
      (slot.k == 2
        ? isHtmlResult(item) && slot.inst.st == item.strings && (key != null || slot.inst.k == null)
        : slot.k ? slot.n == item : !(isNode(item) || isHtmlResult(item)))
    ) {
      unused.delete(slot);
      return slot;
    }
  });
  for (const slot of unused) eachNode(slot, (node) => (node as ChildNode).remove());

  const next = items.map((item, i): Slot => {
    let slot = match[i];
    if (isHtmlResult(item)) {
      if (!slot) {
        slot = { k: 2, inst: X.n(item, svg, end) };
      } else X.c(slot.inst, item.values);
    } else if (isNode(item)) {
      homes.set(item, (slot ||= { k: 1, n: item }));
    } else {
      const text = "" + item;
      slot ||= { k: 0, n: document.createTextNode(text) };
      if (slot.n.data != text) slot.n.data = text;
    }
    return slot!;
  });

  let cursor: Node | null = start.nextSibling;
  // moveBefore() keeps focus, iframes and animations. Safari does not have it (#357).
  const moves = "moveBefore" in parent;
  const move = (node: Node, before: Node | null) =>
    (parent as any)[moves && node.parentNode == parent ? "moveBefore" : "insertBefore"](node, before);
  const holdsFocus = (node: Node) => !moves && node.contains((parent.getRootNode() as Document).activeElement);
  const nodes: Node[] = [];
  for (const slot of next) eachNode(slot, (node) => nodes.push(node));
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node != cursor) {
      // Put aside what is in front of this node, when that is less work than moving
      // this node: only one is in front, and it does not belong right behind this one.
      // Also when someone is typing in here: a move would take the focus and close a
      // phone's keyboard.
      const typing = holdsFocus(node);
      const front: Node[] = [];
      let n = cursor;
      for (; n && n != end && n != node && (typing || !front[0]); n = n.nextSibling) front.push(n);
      if (n == node && (typing || (nodes[i + 1] != cursor && !holdsFocus(cursor!)))) {
        const to = typing ? node.nextSibling : end;
        for (const other of front) move(other, to);
        // A move can run a component's code, which can remove this node.
        cursor = node.parentNode == parent ? node : end;
      }
    }
    if (node == cursor) cursor = node.nextSibling;
    else move(node, cursor);
  }
  while (cursor && cursor != end) {
    const after: Node | null = cursor.nextSibling;
    (cursor as ChildNode).remove();
    cursor = after;
  }
  part.s = next;
}

function onEvent(this: PartInst, e: Event): void {
  // A form that does not say where or how to send would only load the page again.
  // Only a real submit event has a `submitter`, and it can be null.
  const by = (e as SubmitEvent).submitter;
  if (
    by !== undefined &&
    e.target == this.el &&
    !["action", "method"].some((a) => this.el!.hasAttribute(a) || by?.hasAttribute("form" + a))
  )
    e.preventDefault();
  this.h!.call(this.el, e);
}

function attrText(v: unknown): string {
  return v == null || v === false ? "" : "" + v;
}

/**
 * Set `.value`. In the field someone is typing in, the browser would put the
 * caret at the end, so put it back behind the same letter.
 */
function setValue(el: any, value: unknown): void {
  const old = el.value;
  const { selectionStart, selectionEnd, selectionDirection } = el;
  el.value = value;
  // Not every input type has a selection. A caret at the end stays at the end.
  if (
    typeof old != "string" ||
    selectionStart == null ||
    selectionStart == old.length ||
    el.getRootNode().activeElement != el
  )
    return;
  const now = el.value;
  const move = (at: number) => {
    if (now.startsWith(old.slice(0, at))) return at;
    if (now.endsWith(old.slice(at))) return now.length - old.length + at;
    // Changed on both sides, as when an app adds spaces to a number: find each
    // letter, but only a few places ahead, so the caret does not run away.
    let to = 0;
    for (let i = 0; i < at; i++) to += now.slice(to, to + 4).indexOf(old[i]) + 1 || 1;
    return to;
  };
  el.setSelectionRange?.(move(selectionStart), move(selectionEnd), selectionDirection);
}

/** Default commit (no client remount / value= follow). */
function leanCommit(inst: Inst, values: readonly unknown[]): void {
  // Properties go last: .value of a <select> needs its options.
  for (let late = 0; late < 2; late++) {
    for (const part of inst.ps) {
      const { t, c } = part;
      const el = part.el as any;
      if (+(t == 3) !== late || (t && !el)) continue;
      const { nm: name, sg } = c;
      const prev = part.pr as unknown[];
      let v = values[part.i];
      if (late) {
        if (el[name] !== v) {
          if (name == "value") setValue(el, v);
          else el[name] = v;
        }
      } else if (t == 1 && !c.w) {
        const all = c.o.map((h) => values[h]);
        if (prev == NO_VAL || all.some((x, h) => x !== prev[h])) {
          part.pr = all;
          el.setAttribute(name, sg.reduce((out, str, h) => out + attrText(all[h - 1]) + str));
        }
      } else if (prev !== v) {
        part.pr = v;
        if (!t) commitChild(part, v);
        else if (t == 4) {
          const handler = typeof v == "function" ? (v as EventListener) : null;
          if (!handler !== !part.h) {
            el[handler ? "addEventListener" : "removeEventListener"](name, part);
          }
          part.h = handler;
        } else {
          if (t == 2) v = !!v;
          const a = /^aria-/i.test(name); // a: aria-* attribute
          if (v == null || (v === false && !a)) el.removeAttribute(name);
          else el.setAttribute(name, v === true && !a ? "" : "" + v);
          if (t == 2 && (name == "checked" || name == "selected") && (prev == NO_VAL || el[name] === !!prev))
            el[name] = v;
        }
      }
    }
  }
}

function defaultNest(item: HtmlResult, svg: boolean, end: Comment): Inst {
  const nested = mountInst(item, svg, (nodes) => end.before(...nodes));
  nested.k = keyOf(item);
  return nested;
}

X.c = leanCommit; // c: commit
X.n = defaultNest; // n: nest mount

const commitInst = (inst: Inst, values: readonly unknown[]): void => X.c(inst, values);

export {
  MARKER,
  END,
  NO_VAL,
  views,
  busy,
  homes,
  getCompiled,
  parse,
  isSvgContext,
  mountInst,
  commitInst,
  flatten,
  isHtmlResult,
  isNode,
  keyOf,
  onEvent,
  setValue,
  attrText,
};
