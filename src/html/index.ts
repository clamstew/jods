/**
 * Optional tagged-template HTML (`jods/html`).
 *
 * `html` returns `{ strings, values }`. `render(container, result)` mounts once
 * and updates drop zones in place when the same call-site `TemplateStringsArray`
 * is reused. Import from `jods/html` so unused apps pay 0 bytes elsewhere.
 */

import {
  getCurrentSubscriber,
  setCurrentSubscriber,
} from "../core/store/subscriber-bag";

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

// ---------------------------------------------------------------------------
// PROTOTYPE (not for merge as is): memo(key, deps, fn)
//
// A child value that owns one keyed, memoized, self-tracking template region:
// - `key` matches it to its previous DOM like `key=${id}` does
// - `fn` is skipped while every entry of `deps` is the same as last time
// - `fn` runs with its own jods tracker, so a store key it read repaints only
//   this region, without running the surrounding render()
// ---------------------------------------------------------------------------

type Scope = {
  d: readonly unknown[]; // d: deps of the last run
  f: () => HtmlResult; // f: latest template function
  s: (() => void) & { _j?: number; _fx?: Set<Set<unknown>> | 0 }; // s: store tracker
  q: number; // q: queued for a self repaint
  dead: number; // dead: untracked, must run on the next commit
  inst: Inst;
};

class Memo {
  constructor(
    readonly k: unknown,
    readonly d: readonly unknown[],
    readonly f: () => HtmlResult
  ) {}
}

/** PROTOTYPE: keyed, memoized, self-tracking child. See the block comment above. */
export function memo(
  key: unknown,
  deps: readonly unknown[],
  fn: () => HtmlResult
): unknown {
  return new Memo(key, deps, fn);
}

let liveScopes = 0; // liveScopes: tracked scopes, so plain templates skip disposal walks
let dirty: Scope[] = []; // dirty: scopes waiting for the flush microtask

function untrack(scope: Scope): void {
  const sub = scope.s;
  if (sub._fx) for (const set of sub._fx) set.delete(sub);
  sub._fx = 0;
}

function runScope(scope: Scope): HtmlResult {
  untrack(scope);
  scope.q = scope.dead = 0;
  const prev = getCurrentSubscriber();
  setCurrentSubscriber(scope.s);
  try {
    const result = scope.f();
    if (!isHtmlResult(result)) throw new TypeError("memo fn must return html`...`");
    return result;
  } finally {
    setCurrentSubscriber(prev);
  }
}

function newScope(item: Memo): Scope {
  const scope: Scope = {
    d: item.d,
    f: item.f,
    s: () => {
      if (!scope.q && !scope.dead) {
        scope.q = 1;
        if (dirty.push(scope) === 1) queueMicrotask(flushScopes);
      }
    },
    q: 0,
    dead: 0,
    inst: undefined as unknown as Inst,
  };
  scope.s._j = 1; // _j: jods store tracker (see core get trap)
  liveScopes++;
  return scope;
}

function disposeInst(inst: Inst): void {
  const scope = inst.m;
  if (scope && !scope.dead) {
    untrack(scope);
    scope.dead = 1;
    liveScopes--;
  }
  for (const part of inst.parts)
    for (const slot of part.slots) if (slot.k === 2) disposeInst(slot.inst);
}

/** Run a scope again and commit into its own nodes. */
function rerunScope(scope: Scope): void {
  if (scope.dead) liveScopes++;
  const result = runScope(scope);
  const inst = scope.inst;
  if (result.strings !== inst.strings) {
    // Another template: swap this region's nodes in place.
    const first = inst.nodes[0];
    const parent = first.parentNode!;
    const fresh = mountInst(result, isSvgContext(parent));
    for (const n of fresh.nodes) parent.insertBefore(n, first);
    for (const part of inst.parts)
      for (const slot of part.slots) removeSlot(slot);
    for (const n of inst.nodes) n.parentNode?.removeChild(n);
    inst.strings = fresh.strings;
    inst.nodes = fresh.nodes;
    inst.parts = fresh.parts;
  }
  commitInst(inst, result.values);
}

function flushScopes(): void {
  const list = dirty;
  dirty = [];
  for (const scope of list) {
    if (!scope.q || scope.dead) continue;
    if (!scope.inst.nodes[0].isConnected) {
      // Detached since it was queued: stop tracking, repaint on the next commit.
      scope.q = 0;
      untrack(scope);
      scope.dead = 1;
      liveScopes--;
      continue;
    }
    rerunScope(scope);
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
  m?: Scope; // m: memo scope that owns this instance (prototype)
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
const fragNodes = new WeakMap<DocumentFragment, Node[]>();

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
    } else if (attrName === "key" && !markup.trim().lastIndexOf("<")) {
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

let walker: TreeWalker | undefined; // walker: shared element + comment walker

/** Walk elements and comments under `root` in document order. */
function walkFrom(root: Node): TreeWalker {
  walker ||= document.createTreeWalker(document, 129);
  walker.currentNode = root;
  return walker;
}

/**
 * Parse a call site's markup once and record each part's node by its position
 * in document order, so an instance finds its nodes without reading markers.
 */
function parse(c: Compiled, svg: boolean): Proto {
  const t = document.createElement("template");
  const wrap = svg && !/^\s*<svg[\s>/]/i.test(c.markup);
  t.innerHTML = wrap ? "<svg>" + c.markup + "</svg>" : c.markup;
  const root = wrap ? t.content.firstChild! : t.content;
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
 * Clone a parsed call site and bind its parts. The clone is made inside the
 * template's inert document so custom elements still upgrade on insertion.
 */
function mountInst(result: HtmlResult, svg: boolean): Inst {
  const c = getCompiled(result.strings);
  const cache = c.tpl || (c.tpl = []);
  const proto = cache[+svg] || (cache[+svg] = parse(c, svg));
  const root = proto.root.cloneNode(true);
  const found: (Node | null)[] = []; // found: clone nodes by position
  const w = walkFrom(root);
  for (let n = 0; n < proto.n; n++) found.push(w.nextNode());
  const at = proto.at;
  const parts: PartInst[] = [];
  for (let p = 0; p < c.parts.length; p++) {
    const part = c.parts[p];
    const node = found[at[p * 2]];
    parts.push({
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
    });
  }
  return { strings: result.strings, nodes: Array.from(root.childNodes), parts };
}

function flatten(v: unknown, out: unknown[]): void {
  if (isSkip(v)) return;
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) flatten(v[i], out);
    return;
  }
  if (v instanceof DocumentFragment) {
    let tracked = fragNodes.get(v);
    if (v.childNodes.length) {
      tracked = Array.from(v.childNodes);
      fragNodes.set(v, tracked);
    }
    if (tracked) {
      for (let i = 0; i < tracked.length; i++) out.push(tracked[i]);
    }
    return;
  }
  out.push(v);
}

function isHtmlResult(v: unknown): v is HtmlResult {
  return v instanceof Result;
}

function place(parent: Node, node: Node, cursor: Node | null): Node | null {
  if (node !== cursor) {
    // moveBefore keeps focus, iframes, and animations across a reorder.
    (parent as any)[
      node.parentNode === parent && "moveBefore" in parent
        ? "moveBefore"
        : "insertBefore"
    ](node, cursor);
  } else cursor = node.nextSibling;
  return cursor;
}

function slotNodes(slot: Slot): Node[] {
  return slot.k === 2 ? slot.inst.nodes : [slot.n];
}

function removeSlot(slot: Slot): void {
  if (liveScopes && slot.k === 2) disposeInst(slot.inst);
  for (const n of slotNodes(slot)) n.parentNode?.removeChild(n);
}

/** Root `key` of an html result, or undefined when it has none. */
function keyOf(v: unknown): unknown {
  return v instanceof Memo
    ? v.k
    : isHtmlResult(v)
      ? v.values[getCompiled(v.strings).k!]
      : undefined;
}

function commitChild(part: PartInst, value: unknown): void {
  const start = part.start;
  const end = part.end;
  if (!start || !end || !start.parentNode) return;
  const parent = start.parentNode;
  const items: unknown[] = [];
  flatten(value, items);
  const prev = part.slots;
  const next: Slot[] = [];
  const svg = isSvgContext(parent);

  // Match first and drop unused slots before committing, so a node that moves
  // from an old slot into a new template is not removed from its new home.
  const keyed = new Map<unknown, Slot>(); // keyed: previous slots by key
  const unused = new Set(prev);
  for (const slot of prev) keyed.set((slot as any).inst?.key, slot);
  const match = items.map((item: any, i) => {
    const key = keyOf(item);
    const slot: any = key == null ? prev[i] : keyed.get(key);
    // Unkeyed items match by position, and never take over a keyed slot.
    if (
      unused.has(slot) &&
      (slot.k === 2
        ? (item instanceof Memo
            ? !!slot.inst.m
            : !slot.inst.m && slot.inst.strings === item.strings) &&
          slot.inst.key == key
        : slot.k
          ? slot.n === item
          : !(item instanceof Node || isHtmlResult(item) || item instanceof Memo))
    ) {
      unused.delete(slot);
      return slot;
    }
  });
  unused.forEach(removeSlot);

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    let slot = match[i];
    if (item instanceof Memo) {
      if (!slot) {
        const scope = newScope(item);
        const result = runScope(scope);
        const inst = (scope.inst = mountInst(result, svg));
        inst.key = item.k;
        inst.m = scope;
        for (const n of inst.nodes) parent.insertBefore(n, end);
        commitInst(inst, result.values);
        slot = { k: 2, inst };
      } else {
        const scope: Scope = slot.inst.m;
        const was = scope.d;
        const now = item.d;
        let same = !scope.dead && was.length === now.length;
        for (let d = 0; same && d < now.length; d++) same = Object.is(was[d], now[d]);
        scope.f = item.f;
        scope.d = now;
        if (!same) rerunScope(scope);
      }
    } else if (isHtmlResult(item)) {
      if (!slot) {
        const inst = mountInst(item, svg);
        inst.key = keyOf(item);
        for (const n of inst.nodes) parent.insertBefore(n, end);
        slot = { k: 2, inst };
      }
      commitInst(slot.inst, item.values);
    } else if (item instanceof Node) {
      slot ||= { k: 1, n: item };
    } else {
      const text = String(item);
      slot ||= { k: 0, n: document.createTextNode(text) };
      if (slot.n.data !== text) slot.n.data = text;
    }
    next.push(slot);
  }

  let cursor: Node | null = start.nextSibling;
  let firsts: Map<Node, Slot> | undefined; // firsts: first node of each kept slot
  for (const slot of next) {
    const ns = slotNodes(slot);
    // A kept slot that moves down sits in front of the one we want: step over
    // it and let its own turn move it (see jods/list).
    if (cursor && ns.length && ns[0] !== cursor) {
      firsts ||= new Map(next.map((s) => [slotNodes(s)[0], s]));
      const other = firsts.get(cursor);
      if (other && other !== slot) {
        const on = slotNodes(other);
        if (on[on.length - 1].nextSibling === ns[0]) cursor = ns[0];
      }
    }
    for (const n of ns) cursor = place(parent, n, cursor);
  }
  while (cursor && cursor !== end) {
    const n = cursor.nextSibling;
    parent.removeChild(cursor);
    cursor = n;
  }
  part.slots = next;
}

function onEvent(this: PartInst, e: Event): void {
  this.handler!.call(this.el, e);
}

function attrText(v: unknown): string {
  return v == null || v === false ? "" : String(v);
}

function commitInst(inst: Inst, values: readonly unknown[]): void {
  const parts = inst.parts;
  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    if (part.t === 3) continue;
    if (part.t !== 0 && !part.el) continue;
    if (part.t === 0) {
      const v = values[part.i];
      if (part.prev === v) continue;
      part.prev = v;
      commitChild(part, v);
      continue;
    }
    if (part.t === 1) {
      const el = part.el!;
      const name = part.c.name;
      if (part.c.whole) {
        const v = values[part.i];
        if (part.prev === v) continue;
        part.prev = v;
        if (v == null || v === false) el.removeAttribute(name);
        else el.setAttribute(name, v === true ? "" : String(v));
      } else {
        const holes = part.c.holes;
        const strs = part.c.strs;
        let same = part.prev !== NO_VAL;
        if (same) {
          const prevH = part.prev as unknown[];
          for (let h = 0; h < holes.length; h++) {
            if (prevH[h] !== values[holes[h]]) {
              same = false;
              break;
            }
          }
        }
        if (same) continue;
        const snap: unknown[] = [];
        let out = strs[0];
        for (let h = 0; h < holes.length; h++) {
          const hv = values[holes[h]];
          snap.push(hv);
          out += attrText(hv) + strs[h + 1];
        }
        part.prev = snap;
        el.setAttribute(name, out);
      }
      continue;
    }
    if (part.t === 2) {
      const v = values[part.i];
      if (part.prev === v) continue;
      part.prev = v;
      if (v) part.el!.setAttribute(part.c.name, "");
      else part.el!.removeAttribute(part.c.name);
      continue;
    }
    // Events: the part itself is the listener and calls the current handler,
    // so a new inline function each render costs no DOM call.
    const v = values[part.i];
    if (part.prev === v) continue;
    part.prev = v;
    const handler = typeof v === "function" ? (v as EventListener) : null;
    if (!handler !== !part.handler) {
      part.el![handler ? "addEventListener" : "removeEventListener"](
        part.c.name,
        part
      );
    }
    part.handler = handler;
  }

  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    if (part.t !== 3 || !part.el) continue;
    const v = values[part.i];
    const el = part.el as any;
    const name = part.c.name;
    if (el[name] !== v) el[name] = v;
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
    (inst.nodes.length
      ? inst.nodes.some((n) => n.parentNode !== container)
      : container.childNodes.length);

  if (!inst || inst.strings !== result.strings || detached) {
    if (inst && liveScopes) disposeInst(inst);
    const svg = isSvgContext(container as Node);
    inst = mountInst(result, svg);
    container.replaceChildren(...inst.nodes);
    views.set(container as Node, inst);
  }
  commitInst(inst, result.values);
}
