/**
 * Optional tagged-template HTML (`jods/html`).
 *
 * `html` returns `{ strings, values }`. `render(container, result)` mounts once
 * and updates drop zones in place when the same call-site `TemplateStringsArray`
 * is reused. Import from `jods/html` so unused apps pay 0 bytes elsewhere.
 */

/** Runtime key is `Symbol.for("jods.render")`. */
const jodsRender: unique symbol = Symbol.for("jods.render") as never;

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
    readonly values: readonly unknown[]
  ) {}
  [jodsRender](root: ParentNode): void {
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
  tops?: Map<Node, PartInst>; // tops: start marker to part, for holes at the root
  m?: boolean; // m: its first values are being set, so it may not be in the page yet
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

const isSkip = (v: unknown) =>
  v == null || v === true || v === false;

const isSpace = (c: string) =>
  c === " " || c === "\n" || c === "\t" || c === "\r";

const isTagStart = (c: string) =>
  c === "/" || (c >= "A" && c <= "Z") || (c >= "a" && c <= "z");

const isRawTag = (n: string) =>
  n === "textarea" || n === "title" || n === "style" || n === "script";

/** Parse static markup + drop zones once per call-site strings. */
function compile(strings: TemplateStringsArray): Compiled {
  let src = strings[0];
  for (let s = 1; s < strings.length; s++) {
    src += "\u0001" + (s - 1) + "\u0001" + strings[s];
  }

  const parts: TplPart[] = [];
  let key: number | undefined; // key: root `key` value index
  let markup = "";
  let i = 0;
  let nextMark = 0;
  let curMark = -1;
  // 0 text, 1 tag, 2 attr name, 3 after '=', 4 dq, 5 sq, 6 unquoted value,
  // 7 comment, 8 <!...>/<?...>, 9 space after attr name (maybe '=')
  let st = 0; // st: lexer state
  let attrName = "";
  let holes: number[] = [];
  let strs: string[] = [""];
  let pending = "";
  let closing = false;
  let raw = "";

  const markEl = () => {
    if (curMark < 0) curMark = nextMark++;
    return curMark;
  };

  const pushStaticAttr = () => {
    markup += pending;
    pending = "";
  };

  const finishAttr = () => {
    if (!holes.length) {
      pushStaticAttr();
    } else if (attrName === "key" && holes.length < 2 && !markup.trim().lastIndexOf("<")) {
      // `key=${id}` on the template's first element is identity, not markup.
      key = holes[0];
      pending = "";
    } else {
      pending = "";
      const prefix = attrName[0];
      const el = markEl();
      // 1 attribute, 2 boolean (?), 3 property (.), 4 event (@)
      const t = ("?.@".indexOf(prefix) + 2) as 1 | 2 | 3 | 4;
      parts.push({
        t,
        i: holes[0],
        name: t > 1 ? attrName.slice(1) : attrName,
        el,
        holes,
        strs,
        whole: holes.length < 2 && !strs[0] && !strs[1],
      });
    }
    holes = [];
    strs = [""];
    attrName = "";
  };

  const closeOpen = (self: boolean) => {
    if (st === 2 || st === 9) {
      if (attrName) finishAttr();
      else pushStaticAttr();
    } else if (st === 3 || st === 6) {
      finishAttr();
    }
    const name = markup
      .slice(markup.lastIndexOf("<") + 1)
      .trim()
      .split(/[\s/>]/)[0]
      .toLowerCase();
    if (!closing && curMark >= 0) {
      markup += " " + MARK + '="' + curMark + '"';
    }
    markup += self ? "/>" : ">";
    if (!closing && !self && isRawTag(name)) raw = name;
    curMark = -1;
    st = 0;
  };

  const maybeSelfClose = (c: string) => {
    if (c === "/" && src[i] === ">") {
      i++;
      closeOpen(true);
      return true;
    }
    return false;
  };

  while (i < src.length) {
    if (src.charCodeAt(i) === 1) {
      const close = src.indexOf("\u0001", i + 1); // close: end of the hole token
      const idx = +src.slice(i + 1, close);
      i = close + 1;
      if (st === 0) {
        parts.push({ t: 0, i: idx });
        markup += "<!--" + START + idx + "--><!--" + END + idx + "-->";
      } else if (st === 7 || st === 8) {
        // Holes inside comments / doctype are ignored for binding.
      } else {
        if (st === 2 || st === 9 || st === 3) st = 6;
        holes.push(idx);
        strs.push("");
      }
      continue;
    }

    const c = src[i++];

    if (raw) {
      markup += c;
      const close = "</" + raw;
      if (
        c === ">" &&
        markup.length >= close.length + 1 &&
        markup.slice(-(close.length + 1)).toLowerCase() === close + ">"
      ) {
        raw = "";
        st = 0;
      }
      continue;
    }

    if (st === 0) {
      markup += c;
      if (c === "<") {
        if (src[i] === "!" && src[i + 1] === "-" && src[i + 2] === "-") {
          st = 7;
        } else if (src[i] === "!" || src[i] === "?") {
          st = 8;
        } else if (isTagStart(src[i] || "")) {
          st = 1;
          closing = src[i] === "/";
        }
      }
      continue;
    }

    if (st === 7) {
      markup += c;
      if (c === ">" && markup.endsWith("-->")) st = 0;
      continue;
    }

    if (st === 8) {
      markup += c;
      if (c === ">") st = 0;
      continue;
    }

    if (st === 1) {
      if (c === ">") closeOpen(false);
      else if (maybeSelfClose(c)) {
        /* closed */
      } else {
        markup += c;
        if (!closing && isSpace(c)) {
          st = 2;
          pending = c;
          attrName = "";
        }
      }
      continue;
    }

    if (st === 2) {
      if (c === "=") {
        pending += c;
        st = 3;
      } else if (c === ">") {
        closeOpen(false);
      } else if (maybeSelfClose(c)) {
        /* closed */
      } else if (isSpace(c)) {
        pending += c;
        st = attrName ? 9 : 2;
      } else {
        attrName += c;
        pending += c;
      }
      continue;
    }

    if (st === 9) {
      if (c === "=") {
        pending += c;
        st = 3;
      } else if (isSpace(c)) {
        pending += c;
      } else if (c === ">") {
        closeOpen(false);
      } else if (maybeSelfClose(c)) {
        /* closed */
      } else {
        finishAttr();
        attrName = c;
        pending += c;
        st = 2;
      }
      continue;
    }

    if (st === 3) {
      if (c === ">") {
        closeOpen(false);
      } else if (maybeSelfClose(c)) {
        /* closed */
      } else if (isSpace(c)) {
        pending += c;
      } else if (c === '"') {
        pending += c;
        st = 4;
      } else if (c === "'") {
        pending += c;
        st = 5;
      } else {
        pending += c;
        st = 6;
        strs[strs.length - 1] += c;
      }
      continue;
    }

    if (st === 4 || st === 5) {
      const q = st === 4 ? '"' : "'";
      if (c === q) {
        pending += c;
        finishAttr();
        st = 2;
      } else {
        pending += c;
        strs[strs.length - 1] += c;
      }
      continue;
    }

    // unquoted value
    if (isSpace(c)) {
      pending += c;
      finishAttr();
      st = 2;
    } else if (c === ">") {
      closeOpen(false);
    } else if (maybeSelfClose(c)) {
      /* closed */
    } else {
      pending += c;
      strs[strs.length - 1] += c;
    }
  }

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
 * to `insert`. `made` gets the instance before any value is set, because a
 * setter may render again.
 *
 * With a component in the markup, values come before `insert`, so its first
 * render already has its props. Other templates go into the page first.
 */
function mountInst(
  result: HtmlResult,
  svg: boolean,
  insert: (...nodes: Node[]) => void,
  made?: (inst: Inst) => void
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
  const inst: Inst = { strings: result.strings, nodes, parts, tops, m: true };
  made?.(inst);
  const early = (c.e ??= /<\w+-/.test(c.markup));
  try {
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
    insert(...((early ? (svg ? root.childNodes : [root]) : nodes) as Node[]));
    if (!early) commitInst(inst, result.values);
  } finally {
    inst.m = false;
  }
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
  if (slot.k !== 2) return fn(slot.n);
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
        ? isHtmlResult(item) && slot.inst.strings === item.strings && slot.inst.key == key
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
        const inst = mountInst(item, svg, (...nodes) => end.before(...nodes));
        inst.key = keyOf(item);
        slot = { k: 2, inst };
      } else commitInst(slot.inst, item.values);
    } else if (isNode(item)) {
      slot ||= { k: 1, n: item };
    } else {
      const text = String(item);
      slot ||= { k: 0, n: document.createTextNode(text) };
      if (slot.n.data !== text) slot.n.data = text;
    }
    return slot!;
  });

  let cursor: Node | null = start.nextSibling;
  const put = (node: Node) => {
    let how = "insertBefore";
    if (node !== cursor && node.parentNode === parent) {
      // Keeps focus, iframes and animations. Safari does not have it (#357).
      if ("moveBefore" in parent) how = "moveBefore";
      else if (node.contains((parent.getRootNode() as Document).activeElement)) {
        // Someone is typing in here, and a move would take the focus and close a
        // phone's keyboard. So this node stays, and those in front go behind it.
        // List them first: a move can run a component's code, which can change the page.
        const front: Node[] = [];
        let n = cursor;
        for (; n && n !== end && n !== node; n = n.nextSibling) front.push(n);
        if (n === node) {
          const after = node.nextSibling;
          front.forEach((other) => parent.insertBefore(other, after));
          cursor = node;
        }
      }
    }
    if (node === cursor) cursor = node.nextSibling;
    else (parent as any)[how](node, cursor);
  };
  next.forEach((slot) => eachNode(slot, put));
  while (cursor && cursor !== end) {
    const n: Node | null = cursor.nextSibling;
    parent.removeChild(cursor);
    cursor = n;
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
        if (el[name] !== v) el[name] = v;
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
          if (v == null || v === false) el.removeAttribute(name);
          else el.setAttribute(name, v === true ? "" : String(v));
        }
      }
    }
  }
}

/**
 * Tagged template that returns a lightweight `{ strings, values }` result.
 * Parsed once per call-site `TemplateStringsArray`.
 */
export function html(
  strings: TemplateStringsArray,
  ...values: unknown[]
): HtmlResult {
  return new Result(strings, values);
}

/**
 * Mount `result` into `container`, or update drop zones in place when the same
 * call-site template is rendered again. Preserves DOM nodes, focus, and input
 * state. Remounts if `container` was cleared externally.
 */
export function render(container: ParentNode, result: HtmlResult): void {
  if (!isHtmlResult(result)) {
    throw new TypeError("html`...` result required");
  }
  let inst = views.get(container as Node);
  const detached =
    inst &&
    !inst.m &&
    (inst.nodes.length
      ? inst.nodes.some((n) => n.parentNode !== container)
      : container.childNodes.length);

  if (!inst || inst.strings !== result.strings || detached) {
    let mine: Inst;
    mountInst(
      result,
      isSvgContext(container as Node),
      // A setter may have drawn another template here in the meantime: keep that one.
      (...nodes) => views.get(container as Node) === mine && container.replaceChildren(...nodes),
      (made) => views.set(container as Node, (mine = made))
    );
  } else commitInst(inst, result.values);
}
