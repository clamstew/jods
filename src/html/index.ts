/**
 * Optional tagged-template HTML (`jods/html`).
 *
 * `html` returns `{ strings, values }`. `render(container, result)` mounts once
 * and updates drop zones in place when the same call-site `TemplateStringsArray`
 * is reused. Import from `jods/html` so unused apps pay 0 bytes elsewhere.
 */

/** Runtime key is `Symbol.for("jods.render")`. */
const jodsRender: unique symbol = Symbol.for("jods.render") as never;

/**
 * Anything can go into a template. An event handler needs no types:
 * `(event) => (state.draft = event.target.value)`, `(event) => event.key`.
 */
export type HtmlValue =
  | ((
      event: Event & { [key: string]: any; target: any; currentTarget: any },
    ) => unknown)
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

/**
 * What `html` returns. Only `html` makes these, so `instanceof` tells a real
 * result from data that merely has `strings` and `values` (parsed JSON).
 */
class Result {
  constructor(
    readonly strings: TemplateStringsArray,
    readonly values: readonly unknown[],
  ) {}
  [jodsRender](root: ParentNode): void {
    render(root, this);
  }
}

// Experiment for #447. Without process.env.IDEA this file is main's.
//  "a1": typed text stays until the bound value changes (`.value=` / `.checked=`)
//  "a2": typed text stays until the store has it, or the form is reset
//  "c":  a function in the place of an attribute is called with the element
//  "d":  `value=` / `?checked=` / `?selected=` also set the field when they change
//  "k":  a changed `key=` replaces its element, wherever it is written. "dk": "d" and "k"
//  "e":  as "d", but only while the field still shows the store's last value. "ek": "e" and "k"
//  "r":  only the part of "k" for the first element of what render() returns
const IDEA = process.env.IDEA;

type AttrPart = {
  t: 1 | 2 | 3 | 4 | 5; // t: part kind (attribute, boolean, property, event, function)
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
  own?: boolean; // own: nobody listens to this field, so typed text is the only copy
  typed?: boolean;
  el?: Element; // el: bound element (attribute, property, event parts)
  handler: EventListener | null;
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
  proto?: Proto; // proto: to make a keyed element again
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

const isSkip = (v: unknown) => v == null || v === true || v === false;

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
      if (!attrName && IDEA !== "c")
        throw new TypeError("html: a value cannot be an attribute name");
      mark = " " + MARK + '="' + tags + '"';
      // 1 attribute, 2 boolean (?), 3 property (.), 4 event (@)
      const t = (
        IDEA === "c" && !attrName ? 5 : "?.@".indexOf(attrName[0]) + 2
      ) as 1 | 2 | 3 | 4 | 5;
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
        const bare = IDEA === "c" && st < 4;
        if (bare && attrName) finishAttr();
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
          if (/[!?]/.test(next))
            until = str.startsWith("!--", i + 1) ? "-->" : ">";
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
        else if (/^(textarea|title|style|script)$/i.test(tag))
          until = "</" + tag.toLowerCase() + ">";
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
  if (!c) {
    c = compile(strings);
    compiled.set(strings, c);
  }
  return c;
}

function isSvgContext(node: Node | null | undefined): boolean {
  const el = node as Element;
  return !!el && el.namespaceURI === SVG_NS && el.localName !== "foreignObject";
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
  insert: (nodes: Node[], inst: Inst) => void,
): Inst {
  const c = getCompiled(result.strings);
  const cache = c.tpl || (c.tpl = []);
  const proto = cache[+svg] || (cache[+svg] = parse(c, svg));
  const root = proto.root.cloneNode(true);
  const found: (Node | null)[] = []; // found: clone nodes by position
  const w = walkFrom(root);
  for (let n = 0; n < proto.n; n++) found.push(w.nextNode());
  const at = proto.at;
  const parts: PartInst[] = [];
  const nodes = Array.from(root.childNodes);
  let tops: Map<Node, PartInst> | undefined;
  for (let p = 0; p < c.parts.length; p++) {
    const part = c.parts[p];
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
      handler: null,
      handleEvent: onEvent,
    };
    parts.push(inst);
    // A child hole at the template's root: its content sits between root nodes.
    if (!part.t && nodes.includes(node as ChildNode)) {
      (tops ||= new Map()).set(node!, inst);
    }
  }
  const inst: Inst = { strings: result.strings, nodes, parts, tops };
  if (IDEA === "k" || IDEA === "dk" || IDEA === "ek") inst.proto = proto;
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
  insert(
    (early ? (svg ? Array.from(root.childNodes) : [root]) : nodes) as Node[],
    inst,
  );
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
        ? isHtmlResult(item) &&
          slot.inst.strings === item.strings &&
          (key != null || slot.inst.key == null)
        : slot.k
          ? slot.n === item
          : !(isNode(item) || isHtmlResult(item)))
    ) {
      unused.delete(slot);
      return slot;
    }
  });
  unused.forEach((slot) =>
    eachNode(slot, (node) => (node as ChildNode).remove()),
  );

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
    (parent as any)[
      moves && node.parentNode === parent ? "moveBefore" : "insertBefore"
    ](node, before);
  const holdsFocus = (node: Node) =>
    !moves && node.contains((parent.getRootNode() as Document).activeElement);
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
      for (
        ;
        n && n !== end && n !== node && (typing || !front[0]);
        n = n.nextSibling
      )
        front.push(n);
      if (
        n === node &&
        (typing || (nodes[i + 1] !== cursor && !holdsFocus(cursor!)))
      ) {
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
    const rest: Node = cursor;
    cursor = cursor.nextSibling;
    (rest as ChildNode).remove();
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
    !["action", "method"].some(
      (a) => this.el!.hasAttribute(a) || by?.hasAttribute("form" + a),
    )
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
    for (let i = 0; i < at; i++)
      to += now.slice(to, to + 4).indexOf(old[i]) + 1 || 1;
    return to;
  };
  el.setSelectionRange?.(
    move(selectionStart),
    move(selectionEnd),
    selectionDirection,
  );
}

const FIELD = /^(input|textarea|select)$/;
/** A field with no listener for its changes on it or around it, in this template. */
const isOwn = (inst: Inst, el: Element, name: string) =>
  /^(value|checked)$/.test(name) &&
  FIELD.test(el.localName) &&
  !inst.parts.some(
    (p) =>
      p.t === 4 &&
      /input|change|key|blur|focusout/.test(p.c.name) &&
      p.el!.contains(el),
  );

/**
 * Make the elements again whose `key` has changed, with their parts unset.
 * They go into the page after the values, so a component has its props first.
 */
function swapKeyed(
  inst: Inst,
  values: readonly unknown[],
): [Element, Element][] {
  const swaps: [Element, Element][] = [];
  for (const part of inst.parts) {
    const old = part.el!;
    if (
      part.t !== 1 ||
      part.c.name !== "key" ||
      !part.c.whole ||
      part.prev === NO_VAL ||
      part.prev === values[part.i] ||
      !old
    )
      continue;
    const { root, at, n } = inst.proto!;
    const copy = root.cloneNode(true);
    const w = walkFrom(copy);
    const found: Node[] = [];
    for (let i = 0; i < n; i++) found.push(w.nextNode()!);
    const el = found[at[inst.parts.indexOf(part) * 2]] as Element;
    el.remove();
    document.adoptNode?.(el);
    customElements.upgrade(el);
    inst.parts.forEach((p, i) => {
      if (!old.contains(p.el!)) return;
      p.el = found[at[i * 2]] as Element;
      p.start = found[at[i * 2]] as Comment;
      p.end = found[at[i * 2 + 1]] as Comment;
      p.prev = NO_VAL;
      p.slots = [];
      p.handler = null;
    });
    inst.nodes = inst.nodes.map((node) => (node === old ? el : node));
    swaps.push([old, el]);
  }
  return swaps;
}

function commitInst(inst: Inst, values: readonly unknown[]): void {
  const swaps =
    IDEA === "k" || IDEA === "dk" || IDEA === "ek"
      ? swapKeyed(inst, values)
      : [];
  // Properties go last: `.value` of a <select> needs its options.
  for (let late = 0; late < 2; late++) {
    for (const part of inst.parts) {
      const { t, c } = part;
      const el = part.el as any;
      if (
        +(
          t === 3 ||
          t === 5 ||
          ((IDEA === "d" || IDEA === "dk" || IDEA === "e" || IDEA === "ek") &&
            t === 1 &&
            c.name === "value")
        ) !== late ||
        (t && !el)
      )
        continue;
      if (IDEA === "c" && t === 5) {
        (values[part.i] as (el: Element) => void)(el);
        continue;
      }
      const { name, strs } = c;
      const prev = part.prev as unknown[];
      let v = values[part.i];
      if ((IDEA === "a1" || IDEA === "a2") && late) {
        const first = part.prev === NO_VAL;
        const same = part.prev === v;
        part.prev = v;
        if (first && (part.own = isOwn(inst, el, name))) {
          el.addEventListener("input", () => (part.typed = true));
          if (IDEA === "a2") {
            const drop = (e: Event) => {
              if (e.target === el.form) part.typed = false;
            };
            el.ownerDocument.addEventListener("reset", drop);
          }
        }
        if (
          part.typed &&
          (IDEA === "a2"
            ? el[name] !== (name === "value" ? String(v ?? "") : v)
            : same)
        )
          continue;
        part.typed = false;
        // So that form.reset() goes back to the store's value.
        if (part.own && name === "checked") el.defaultChecked = v;
        else if (part.own && "defaultValue" in el) el.defaultValue = v ?? "";
      }
      if (late && t === 3) {
        if (el[name] !== v) {
          if (name === "value") setValue(el, v);
          else el[name] = v;
        }
      } else if (t === 1 && !c.whole) {
        const all = c.holes.map((h) => values[h]);
        if (prev === NO_VAL || all.some((x, h) => x !== prev[h])) {
          part.prev = all;
          el.setAttribute(
            name,
            strs.reduce((out, str, h) => out + attrText(all[h - 1]) + str),
          );
        }
      } else if (prev !== v) {
        part.prev = v;
        if (!t) commitChild(part, v);
        else if (t === 4) {
          // The part itself is the listener and calls the current handler, so a
          // new inline function each render costs no DOM call.
          const handler = typeof v === "function" ? (v as EventListener) : null;
          if (!handler !== !part.handler) {
            el[handler ? "addEventListener" : "removeEventListener"](
              name,
              part,
            );
          }
          part.handler = handler;
        } else {
          if (t === 2) v = !!v;
          if (v == null || v === false) el.removeAttribute(name);
          else el.setAttribute(name, v === true ? "" : String(v));
          if (IDEA === "d" || IDEA === "dk" || IDEA === "e" || IDEA === "ek") {
            if (
              (IDEA === "e" || IDEA === "ek") &&
              (prev as unknown) !== NO_VAL &&
              (name === "value"
                ? el.value !== String(prev ?? "")
                : t === 2 && el[name] !== !!prev)
            )
              continue; // someone has typed here, and the store does not have it yet
            if (name === "value" && FIELD.test(el.localName)) {
              if (el.localName === "textarea") el.defaultValue = v ?? "";
              if (el.value !== String(v ?? "")) setValue(el, v ?? "");
            } else if (t === 2 && (name === "checked" || name === "selected"))
              el[name] = v;
          }
        }
      }
    }
  }
  if (IDEA === "k" || IDEA === "dk" || IDEA === "ek")
    for (const [old, el] of swaps) old.replaceWith(el);
}

/**
 * Tagged template that returns a lightweight `{ strings, values }` result.
 * Parsed once per call-site `TemplateStringsArray`.
 */
export function html(
  strings: TemplateStringsArray,
  ...values: HtmlValue[]
): HtmlResult {
  return new Result(strings, values);
}

/**
 * Mount `result` into `container`, or update drop zones in place when the same
 * call-site template is rendered again. Preserves DOM nodes, focus, and input
 * state. Remounts if `container` was cleared externally. A call from inside a
 * render of the same container runs when that render is done; the last one wins.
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
      (!(IDEA === "k" || IDEA === "dk" || IDEA === "ek" || IDEA === "r") ||
        inst.key === keyOf(result)) &&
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
        if (IDEA === "k" || IDEA === "dk" || IDEA === "ek" || IDEA === "r")
          made.key = keyOf(result);
        container.replaceChildren(...nodes);
      });
  } finally {
    const next = busy.get(container);
    busy.delete(container);
    if (next) render(container, next);
  }
}
