/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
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

/**
 * What `html` returns. Only `html` makes these, so `instanceof` tells a real
 * result from data that merely has `strings` and `values` (parsed JSON).
 */
class Result {
  constructor(
    readonly strings: TemplateStringsArray,
    readonly values: readonly unknown[]
  ) {}
  [jodsRender](root: ParentNode, hyd?: number): void | boolean {
    // hyd: adopt existing SSR nodes
    if (hyd) {
      if (take(root, this)) return true;
      render(root, this);
      return false;
    }
    render(root, this);
  }
}

type AttrPart = {
  t: 1 | 2 | 3 | 4; // t: part kind (attribute, boolean, property, event)
  i: number; // i: template value index
  name: string;
  el: number; // el: element index
  holes: number[];
  strs: string[]; // strs: string segments
  whole: boolean;
};

type ChildPart = {
  t: 0; // t: part kind (child)
  i: number; // i: template value index
};

type TplPart = AttrPart | ChildPart;

type Compiled = {
  e?: boolean; // e: has a component, so values are set before its nodes go into the page
  markup: string;
  parts: TplPart[];
  tpl?: (Proto | undefined)[]; // tpl: parsed call site, [html, svg]
  k?: number; // k: template value index of the root element's `key`
};

type Slot =
  | { k: 0; n: Text } // k: slot kind; n: DOM node
  | { k: 1; n: Node }
  | { k: 2; inst: Inst }; // inst: nested template instance

type PartInst = {
  t: number; // t: part kind
  i: number; // i: template value index
  c: AttrPart; // c: compiled part (name, holes, strs, whole)
  prev: unknown;
  el?: Element; // el: bound element (attribute, property, event parts)
  handler?: EventListener | null;
  handleEvent: (e: Event) => void;
  start?: Comment; // start, end: child part markers
  end?: Comment;
  slots: Slot[];
};

type Inst = {
  strings: TemplateStringsArray;
  nodes: Node[];
  parts: PartInst[];
  key?: unknown;
  tops?: Map<Node, PartInst>; // tops: start marker to part, for holes at the root
};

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
const busy = new Map<ParentNode, HtmlResult | undefined>(); // busy: containers in a render, and what to draw after it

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
  let strs = [""];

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
        name: t > 1 ? attrName.slice(1) : attrName,
        el: tags,
        holes,
        strs,
        whole: holes.length < 2 && !strs.join(""),
      });
    }
    holes = [];
    strs = [""];
    attrName = pending = "";
    st = 2;
  };

  strings.forEach((str, s) => {
    if (s) {
      // The hole in front of this string. In a comment it is ignored.
      if (st > 1) {
        if (st < 6) st = 5;
        holes.push(s - 1);
        strs.push("");
      } else if (!st && (!until || until[1] === "/")) {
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
          if (markup.slice(-until.length).toLowerCase() === until) until = "";
        } else if (c === "<") {
          if (/[!?]/.test(next)) until = str.startsWith("!--", i + 1) ? "-->" : ">";
          else if (/[a-z/]/i.test(next)) {
            st = 1;
            tag = "";
            if (next !== "/") tags++;
          }
        }
      } else if (st === 6) {
        pending += c;
        if (c === quote) finishAttr();
        else strs[strs.length - 1] += c;
      } else if (c === ">" || (c === "/" && next === ">")) {
        if (st > 1) finishAttr();
        markup += mark + c;
        mark = "";
        st = +(c === "/");
        if (st) tag = "";
        else if (/^(textarea|title|style|script)$/i.test(tag)) until = "</" + tag.toLowerCase() + ">";
      } else if (st < 2) {
        markup += c;
        if (space && tag[0] !== "/") {
          st = 2;
          pending = c;
        } else tag += c;
      } else {
        if (st === 3 && !space && c !== "=") finishAttr();
        pending += c;
        if (space) {
          if (st > 4) finishAttr();
          else if (st < 3 && attrName) st = 3;
        } else if (st < 4) {
          if (c === "=") st = 4;
          else attrName += c;
        } else if (st < 5 && /["']/.test(c)) {
          quote = c;
          st = 6;
        } else {
          st = 5;
          strs[strs.length - 1] += c;
        }
      }
    }
  });

  return { markup, parts, k: key };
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
    el.namespaceURI === SVG_NS &&
    el.localName !== "foreignObject"
  );
}

/** A parsed call site: the node to clone and where each part's nodes sit. */
type Proto = {
  root: Node;
  at: number[]; // at: two node indexes per part (element, or start and end)
  n: number; // n: nodes to visit to reach the last index
};

/**
 * Walk elements and comments under `root` in document order. One walker per
 * root: linkedom, which many tests run on, cannot move a walker to a new root.
 */
const walkFrom = (root: Node) => document.createTreeWalker(root, 129);

/**
 * Parse a call site's markup once and record each part's node by its position
 * in document order, so an instance finds its nodes without reading markers.
 */
function parse(c: Compiled, svg: boolean): Proto {
  const t = document.createElement("template");
  // In an SVG parent the markup is parsed inside an <svg>, so its nodes are SVG nodes.
  t.innerHTML = svg ? "<svg>" + c.markup + "</svg>" : c.markup;
  const root = svg ? t.content.firstChild! : t.content;
  const els: number[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  const w = walkFrom(root);
  let node: Node | null;
  let n = 0;
  for (; (node = w.nextNode()); n++) {
    if (node.nodeType === 1) {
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
  for (const part of c.parts) {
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
  result: HtmlResult,
  svg: boolean,
  insert: (nodes: Node[], inst: Inst) => void
): Inst {
  const c = getCompiled(result.strings);
  const cache = (c.tpl ||= []);
  const proto = (cache[+svg] ||= parse(c, svg));
  const root = proto.root.cloneNode(true);
  const found: (Node | null)[] = []; // found: clone nodes by position
  const w = walkFrom(root);
  for (let n = 0; n < proto.n; n++) found.push(w.nextNode());
  const nodes = Array.from(root.childNodes);
  const inst = bind(result, c, proto, found, nodes);
  const early = (c.e ??= /<\w+-/.test(c.markup));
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
  if (isNode(v) && v.nodeType === 11) {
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
  if (slot.k !== 2) {
    // A node that another hole has taken since is not this slot's any more.
    if (!slot.k || homes.get(slot.n) === slot) fn(slot.n);
    return;
  }
  const inst = slot.inst;
  for (const node of inst.nodes) {
    fn(node);
    inst.tops?.get(node)?.slots.forEach((inner) => eachNode(inner, fn));
  }
}

function commitChild(part: PartInst, value: unknown): void {
  const { start, end } = part;
  const parent = start?.parentNode;
  if (!parent || !end) return;
  const items: unknown[] = [];
  flatten(value, items);
  const prev = part.slots;
  const svg = isSvgContext(parent);

  // Match first and drop unused slots before committing, so a node that moves
  // from an old slot into a new template is not removed from its new home.
  const keyed = new Map<unknown, Slot>(); // keyed: previous slots by key
  const unused = new Set(prev);
  for (const slot of prev) {
    const k = (slot as any).inst?.key;
    if (!keyed.has(k)) keyed.set(k, slot);
  }
  const match = items.map((item: any, i) => {
    const key = keyOf(item);
    const slot: any = key == null ? prev[i] : keyed.get(key);
    // Unkeyed items match by position, and never take over a keyed slot.
    if (
      unused.has(slot) &&
      (slot.k === 2
        ? isHtmlResult(item) && slot.inst.strings === item.strings && (key != null || slot.inst.key == null)
        : slot.k ? slot.n === item : !(isNode(item) || isHtmlResult(item)))
    ) {
      unused.delete(slot);
      return slot;
    }
  });
  unused.forEach((slot) => eachNode(slot, (node) => (node as ChildNode).remove()));

  const next = items.map((item, i): Slot => {
    let slot = match[i];
    if (isHtmlResult(item)) {
      if (!slot) {
        const inst = mountInst(item, svg, (nodes) => end.before(...nodes));
        inst.key = keyOf(item);
        slot = { k: 2, inst };
      } else commitInst(slot.inst, item.values);
    } else if (isNode(item)) {
      homes.set(item, (slot ||= { k: 1, n: item }));
    } else {
      const text = String(item);
      slot ||= { k: 0, n: document.createTextNode(text) };
      if (slot.n.data !== text) slot.n.data = text;
    }
    return slot!;
  });

  let cursor: Node | null = start.nextSibling;
  // moveBefore() keeps focus, iframes and animations. Safari does not have it (#357).
  const moves = "moveBefore" in parent;
  const move = (node: Node, before: Node | null) =>
    (parent as any)[moves && node.parentNode === parent ? "moveBefore" : "insertBefore"](node, before);
  const holdsFocus = (node: Node) => !moves && node.contains((parent.getRootNode() as Document).activeElement);
  const nodes: Node[] = [];
  next.forEach((slot) => eachNode(slot, (node) => nodes.push(node)));
  nodes.forEach((node, i) => {
    if (node !== cursor) {
      // Put aside what is in front of this node, when that is less work than moving
      // this node: only one is in front, and it does not belong right behind this one.
      // Also when someone is typing in here: a move would take the focus and close a
      // phone's keyboard.
      const typing = holdsFocus(node);
      const front: Node[] = [];
      let n = cursor;
      for (; n && n !== end && n !== node && (typing || !front[0]); n = n.nextSibling) front.push(n);
      if (n === node && (typing || (nodes[i + 1] !== cursor && !holdsFocus(cursor!)))) {
        const to = typing ? node.nextSibling : end;
        front.forEach((other) => move(other, to));
        // A move can run a component's code, which can remove this node.
        cursor = node.parentNode === parent ? node : end;
      }
    }
    if (node === cursor) cursor = node.nextSibling;
    else move(node, cursor);
  });
  while (cursor && cursor !== end) {
    const after: Node | null = cursor.nextSibling;
    (cursor as ChildNode).remove();
    cursor = after;
  }
  part.slots = next;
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
  this.handler!.call(this.el, e);
}

function attrText(v: unknown): string {
  return v == null || v === false ? "" : String(v);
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
    typeof old !== "string" ||
    selectionStart == null ||
    selectionStart === old.length ||
    el.getRootNode().activeElement !== el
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

function commitInst(inst: Inst, values: readonly unknown[]): void {
  // Properties go last: `.value` of a <select> needs its options.
  for (let late = 0; late < 2; late++) {
    for (const part of inst.parts) {
      const { t, c } = part;
      const el = part.el as any;
      if (+(t === 3) !== late || (t && !el)) continue;
      const { name, strs } = c;
      const prev = part.prev as unknown[];
      let v = values[part.i];
      if (late) {
        if (el[name] !== v) {
          if (name === "value") setValue(el, v);
          else el[name] = v;
        }
      } else if (t === 1 && !c.whole) {
        const all = c.holes.map((h) => values[h]);
        if (prev === NO_VAL || all.some((x, h) => x !== prev[h])) {
          part.prev = all;
          el.setAttribute(name, strs.reduce((out, str, h) => out + attrText(all[h - 1]) + str));
        }
      } else if (prev !== v) {
        part.prev = v;
        if (!t) commitChild(part, v);
        else if (t === 4) {
          // The part itself is the listener and calls the current handler, so a
          // new inline function each render costs no DOM call.
          const handler = typeof v === "function" ? (v as EventListener) : null;
          if (!handler !== !part.handler) {
            el[handler ? "addEventListener" : "removeEventListener"](name, part);
          }
          part.handler = handler;
        } else {
          if (t === 2) v = !!v;
          // a: aria-* attribute
          const a = /^aria-/i.test(name);
          if (v == null || (v === false && !a)) el.removeAttribute(name);
          else el.setAttribute(name, v === true && !a ? "" : String(v));
        }
      }
    }
  }
}

const junk = (n: Node | null, stop: Node | null) => {
  // junk: skip whitespace text and foreign comments
  while (
    n &&
    n !== stop &&
    ((n.nodeType === 3 && !(n as Text).data.trim()) ||
      (n.nodeType === 8 && !MARKER.test((n as Comment).data)))
  )
    n = n.nextSibling;
  return n;
};

const mark = (parent: Node, data: string, before: Node | null) => {
  // mark: keep or insert a part comment
  if (before?.nodeType === 8 && (before as Comment).data === data) return before;
  const c = document.createComment(data); // c: marker comment
  parent.insertBefore(c, before);
  return c;
};

function adopt(
  result: HtmlResult,
  svg: boolean,
  parent: Node,
  from: Node | null,
  stop: Node | null
): Inst | null {
  // adopt: bind an html result onto existing SSR nodes
  const c = getCompiled(result.strings); // c: compiled template
  const proto = ((c.tpl ||= [])[+svg] ||= parse(c, svg));
  const next = kids(proto.root, parent, from, stop); // next: node after this instance
  if (next === false) return null;
  let begin = from || parent.firstChild; // begin: first root node
  const fm = // fm: first proto node is a start marker
    proto.root.firstChild?.nodeType === 8 &&
    MARKER.exec((proto.root.firstChild as Comment).data);
  if (fm && !fm[1] && begin?.previousSibling) begin = begin.previousSibling;
  const roots: Node[] = [];
  for (let n = begin; n && n !== (from || stop ? next : stop); n = n.nextSibling)
    roots.push(n);
  const found: Node[] = []; // found: elements and comments in template order
  const visit = (node: Node): Node => {
    // visit: collect template nodes, skipping hole contents
    if (node.nodeType === 1 || node.nodeType === 8) found.push(node);
    if (node.nodeType === 8) {
      const m = MARKER.exec((node as Comment).data);
      if (m && !m[1]) {
        let n: Node | null = node.nextSibling;
        while (n && !(n.nodeType === 8 && (n as Comment).data === "/" + (node as Comment).data))
          n = n.nextSibling;
        if (n) found.push(n);
        return n || node;
      }
      return node;
    }
    if (node.nodeType === 1)
      for (let d = node.firstChild; d; ) d = visit(d).nextSibling;
    return node;
  };
  const after = roots.length ? roots[roots.length - 1].nextSibling : stop; // after: node past this instance
  for (let n: Node | null = roots[0] || null; n && n !== after; ) n = visit(n).nextSibling;
  const inst = bind(result, c, proto, found, roots);
  for (const part of inst.parts)
    if (!part.t && !fill(part, result.values[part.i], svg || isSvgContext(part.start?.parentNode)))
      return null;
  return inst;
}

function bind(
  result: HtmlResult,
  c: Compiled,
  proto: Proto,
  found: (Node | null)[],
  nodes: Node[]
): Inst {
  // bind: attach compiled parts to the nodes of one instance
  const at = proto.at;
  const parts: PartInst[] = [];
  let tops: Map<Node, PartInst> | undefined;
  c.parts.forEach((part, p) => {
    const node = found[at[p * 2]];
    const inst: PartInst = {
      t: part.t,
      i: part.i,
      c: part as AttrPart,
      prev: NO_VAL,
      el: node as Element,
      start: node as Comment,
      end: found[at[p * 2 + 1]] as Comment,
      slots: [],
      handleEvent: onEvent,
    };
    parts.push(inst);
    // A child hole at the template's root: its content sits between root nodes.
    if (!part.t && nodes.includes(node as ChildNode)) {
      (tops ||= new Map()).set(node!, inst);
    }
  });
  return { strings: result.strings, nodes, parts, tops };
}

function kids(
  proto: Node,
  live: Node,
  from: Node | null,
  stop: Node | null
): Node | null | false {
  // kids: match proto children to live children
  const pk = proto.childNodes; // pk: proto children
  let ln: Node | null = from || live.firstChild; // ln: live cursor
  for (let i = 0; i < pk.length; i++) {
    const p = pk[i];
    if (p.nodeType === 8) {
      const m = MARKER.exec((p as Comment).data); // m: marker match
      if (m && !m[1]) {
        let e = i + 1; // e: end marker index
        while (e < pk.length) {
          const em = pk[e].nodeType === 8 && MARKER.exec((pk[e] as Comment).data);
          if (em && em[1] && em[2] === m[2]) break;
          e++;
        }
        let bound: Node | null = null; // bound: proto node after this hole
        for (let j = e + 1; j < pk.length; j++) {
          const b = pk[j];
          if (b.nodeType === 3 && !(b as Text).data.trim()) continue;
          if (b.nodeType === 8 && MARKER.test((b as Comment).data)) continue;
          bound = b;
          break;
        }
        ln = junk(ln, stop);
        const startAt = ln && ln !== stop ? ln : bound ? ln : stop;
        if (bound) {
          while (ln && ln !== stop && !same(ln, bound)) {
            if (ln.nodeType === 3 && bound.nodeType === 3) {
              const at = (ln as Text).data.indexOf((bound as Text).data); // at: static text inside a merged node
              if (at > 0) {
                (ln as Text).splitText(at);
                ln = ln.nextSibling;
                break;
              }
            }
            ln = ln.nextSibling;
          }
          if (!ln || ln === stop || !same(ln, bound)) return false;
        } else while (ln && ln !== stop) ln = ln.nextSibling;
        mark(live, (p as Comment).data, startAt);
        ln = mark(live, END + m[2], bound ? ln : stop).nextSibling;
        i = e;
        continue;
      }
      if (m?.[1]) continue;
    }
    if (p.nodeType === 3 && !(p as Text).data.trim()) continue;
    ln = junk(ln, stop);
    if (p.nodeType === 1) {
      if (!ln || ln === stop || ln.nodeType !== 1 || (ln as Element).localName !== (p as Element).localName)
        return false;
      if (kids(p, ln, (ln as Element).firstChild, null) === false) return false;
      ln = ln.nextSibling;
    } else if (p.nodeType === 3) {
      if (!ln || ln === stop || ln.nodeType !== 3) return false;
      const want = (p as Text).data, got = (ln as Text).data; // want, got: static text
      if (got === want) ln = ln.nextSibling;
      else if (got.startsWith(want)) {
        (ln as Text).splitText(want.length);
        ln = ln.nextSibling;
      } else return false;
    } else if (p.nodeType === 8 && ln?.nodeType === 8 && (ln as Comment).data === (p as Comment).data)
      ln = ln.nextSibling;
  }
  if (from || stop) return ln;
  ln = junk(ln, stop);
  return ln ? false : ln;
}

function same(live: Node, proto: Node): boolean {
  // same: live node matches the next static proto node
  if (proto.nodeType === 1)
    return live.nodeType === 1 && (live as Element).localName === (proto as Element).localName;
  if (proto.nodeType === 3)
    return live.nodeType === 3 && (live as Text).data.startsWith((proto as Text).data);
  return proto.nodeType === 8 && live.nodeType === 8;
}

function fill(part: PartInst, value: unknown, svg: boolean): boolean {
  // fill: bind a child hole to the nodes already in it
  const { start, end } = part;
  const parent = start?.parentNode;
  if (!parent || !end) return false;
  const items: unknown[] = [];
  flatten(value, items);
  let cursor: Node | null = start.nextSibling;
  const slots: Slot[] = [];
  for (const item of items) {
    cursor = junk(cursor, end);
    if (isHtmlResult(item)) {
      const nested = adopt(item, svg, parent, cursor, end);
      if (!nested) return false;
      nested.key = keyOf(item);
      slots.push({ k: 2, inst: nested });
      const last = nested.nodes[nested.nodes.length - 1];
      cursor = last ? last.nextSibling : cursor;
    } else if (isNode(item)) {
      const slot: Slot = { k: 1, n: item };
      homes.set(item, slot);
      slots.push(slot);
      if (cursor === item) cursor = cursor.nextSibling;
    } else {
      if (!cursor || cursor === end || cursor.nodeType !== 3) return false;
      slots.push({ k: 0, n: cursor as Text });
      cursor = cursor.nextSibling;
    }
  }
  cursor = junk(cursor, end);
  if (cursor && cursor !== end) return false;
  part.slots = slots;
  return true;
}

function take(container: ParentNode, result: HtmlResult): boolean {
  // take: adopt SSR DOM into this container
  if (!container.firstChild) return false;
  const inst = adopt(result, isSvgContext(container as Node), container, null, null);
  if (!inst) return false;
  views.set(container as Node, inst);
  commitInst(inst, result.values);
  return true;
}

// The example is last: an editor takes ` @input` for a tag and ends the text there.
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
export function html(
  strings: TemplateStringsArray,
  ...values: HtmlValue[]
): HtmlResult {
  return new Result(strings, values);
}

// Remounts if `container` was cleared externally. A call from inside a render of the same
// container runs when that render is done; the last one wins.
/**
 * Shows `result` in `container`, outside of an element. The next call changes only what is
 * different, so focus and typed text stay.
 */
export function render(container: ParentNode, result: HtmlResult): void {
  if (!isHtmlResult(result)) {
    throw new TypeError("html`...` result required");
  }
  // Rows that move or leave can run code that renders this container again. That
  // render waits for this one, or both would change the same nodes.
  if (busy.has(container)) {
    busy.set(container, result);
    return;
  }
  busy.set(container, undefined);
  try {
    const inst = views.get(container as Node);
    if (
      inst?.strings === result.strings &&
      (inst.nodes.length
        ? inst.nodes.every((n) => n.parentNode === container)
        : !container.childNodes.length)
    )
      commitInst(inst, result.values);
    else
      mountInst(result, isSvgContext(container as Node), (nodes, made) => {
        // A setter may have asked for another template: do not show this one first.
        // It may have taken nodes from the page, so the next one starts fresh.
        if ((busy.get(container) || result).strings !== result.strings)
          return void views.delete(container);
        views.set(container as Node, made);
        container.replaceChildren(...nodes);
      });
  } finally {
    const next = busy.get(container);
    busy.delete(container);
    if (next) render(container, next);
  }
}
