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

const htmlProto = {
  [jodsRender](this: HtmlResult, root: ParentNode): void {
    render(root, this);
  },
};

type AttrPart = {
  t: 1; // t: part kind
  i: number; // i: template value index
  name: string;
  el: number; // el: element index
  holes: number[];
  strs: string[]; // strs: string segments
  whole: boolean;
};

type BoundPart = {
  t: 0 | 2 | 3 | 4; // t: part kind
  i: number; // i: template value index
  name?: string;
  el?: number; // el: element index
};

type TplPart = AttrPart | BoundPart;

type Compiled = {
  markup: string;
  parts: TplPart[];
  k?: number; // k: template value index of the root element's `key`
};

type Slot =
  | { k: 0; n: Text } // k: slot kind; n: DOM node
  | { k: 1; n: Node }
  | { k: 2; inst: Inst }; // inst: nested template instance

type PartInst = {
  t: number; // t: part kind
  i: number; // i: template value index
  prev: unknown;
  name?: string;
  el?: Element;
  handler?: EventListener | null;
  holes?: number[];
  strs?: string[];
  whole?: boolean;
  start?: Comment;
  end?: Comment;
  slots?: Slot[];
};

type Inst = {
  strings: TemplateStringsArray;
  nodes: Node[];
  parts: PartInst[];
  key?: unknown;
};

const SVG_NS = "http://www.w3.org/2000/svg";
const M = "j" + Math.random().toString(36).slice(2, 8); // M: marker prefix
const MARK = "data-" + M; // MARK: marker attribute
const START = M + "#"; // START: start comment prefix
const END = "/" + START; // END: end comment prefix
const NO_VAL = {}; // NO_VAL: no previous value
const branded = new WeakSet<object>();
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

function holeIndex(src: string, i: number): [number, number] {
  let j = i + 1;
  while (src.charCodeAt(j) !== 1) j++;
  return [+src.slice(i + 1, j), j + 1];
}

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
      if (prefix === "?" || prefix === "." || prefix === "@") {
        parts.push({
          t: prefix === "?" ? 2 : prefix === "." ? 3 : 4,
          i: holes[0],
          name: attrName.slice(1),
          el,
        });
      } else {
        const whole =
          holes.length === 1 &&
          strs.length === 2 &&
          strs[0] === "" &&
          strs[1] === "";
        parts.push({
          t: 1,
          i: holes[0],
          name: attrName,
          el,
          holes: holes.slice(),
          strs: strs.slice(),
          whole,
        });
      }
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
      const [idx, next] = holeIndex(src, i);
      i = next;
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

function walk(
  node: Node,
  els: Element[],
  starts: Map<number, Comment>,
  ends: Map<number, Comment>
): void {
  const type = node.nodeType;
  if (type === 1) {
    const el = node as Element;
    const mark = el.getAttribute(MARK);
    if (mark != null) {
      els[+mark] = el;
      el.removeAttribute(MARK);
    }
    for (let c = node.firstChild; c; c = c.nextSibling) walk(c, els, starts, ends);
  } else if (type === 8) {
    const d = (node as Comment).data;
    const close = d[0] === "/";
    const pre = close ? END : START;
    const rest = d.slice(pre.length);
    if (d.indexOf(pre) === 0 && /^\d+$/.test(rest)) {
      const id = +rest;
      if (close) {
        if (starts.has(id) && !ends.has(id)) ends.set(id, node as Comment);
      } else if (!starts.has(id)) starts.set(id, node as Comment);
    }
  } else if (type === 11) {
    for (let c = node.firstChild; c; c = c.nextSibling) walk(c, els, starts, ends);
  }
}

function isSvgContext(node: Node | null | undefined): boolean {
  const el = node as Element;
  return (
    !!el &&
    el.namespaceURI === SVG_NS &&
    el.localName !== "foreignObject"
  );
}

function cloneMarkup(markup: string, svg: boolean): DocumentFragment {
  const t = document.createElement("template");
  const wrap = svg && !/^\s*<svg[\s>/]/i.test(markup);
  t.innerHTML = wrap ? "<svg>" + markup + "</svg>" : markup;
  const frag = document.createDocumentFragment();
  if (wrap) {
    const root = t.content.firstChild as Element;
    while (root.firstChild) frag.appendChild(root.firstChild);
  } else {
    frag.appendChild(t.content);
  }
  return frag;
}

function bind(c: Compiled, frag: DocumentFragment): PartInst[] {
  const els: Element[] = [];
  const starts = new Map<number, Comment>();
  const ends = new Map<number, Comment>();
  walk(frag, els, starts, ends);
  const out: PartInst[] = [];
  for (let p = 0; p < c.parts.length; p++) {
    const part = c.parts[p];
    if (part.t === 0) {
      out.push({
        t: 0,
        i: part.i,
        prev: NO_VAL,
        start: starts.get(part.i),
        end: ends.get(part.i),
        slots: [],
      });
    } else if (part.t === 1) {
      out.push({
        t: 1,
        i: part.i,
        prev: NO_VAL,
        name: part.name,
        el: els[part.el],
        holes: part.holes,
        strs: part.strs,
        whole: part.whole,
      });
    } else {
      out.push({
        t: part.t,
        i: part.i,
        prev: NO_VAL,
        name: part.name,
        el: els[part.el!],
        handler: null,
      });
    }
  }
  return out;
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
  return !!v && typeof v === "object" && branded.has(v as object);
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
  for (const n of slotNodes(slot)) n.parentNode?.removeChild(n);
}

function mountInst(result: HtmlResult, svg: boolean): Inst {
  const c = getCompiled(result.strings);
  const frag = cloneMarkup(c.markup, svg);
  const parts = bind(c, frag);
  const nodes = Array.from(frag.childNodes);
  return { strings: result.strings, nodes, parts };
}

/** Root `key` of an html result, or undefined when it has none. */
function keyOf(v: unknown): unknown {
  return isHtmlResult(v) ? v.values[getCompiled(v.strings).k!] : undefined;
}

function commitChild(part: PartInst, value: unknown): void {
  const start = part.start;
  const end = part.end;
  if (!start || !end || !start.parentNode) return;
  const parent = start.parentNode;
  const items: unknown[] = [];
  flatten(value, items);
  const prev = part.slots!;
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
        ? slot.inst.strings === item.strings && slot.inst.key == key
        : slot.k ? slot.n === item : !(item instanceof Node || isHtmlResult(item)))
    ) {
      unused.delete(slot);
      return slot;
    }
  });
  unused.forEach(removeSlot);

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    let slot = match[i];
    if (isHtmlResult(item)) {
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
  for (const slot of next)
    for (const n of slotNodes(slot)) cursor = place(parent, n, cursor);
  while (cursor && cursor !== end) {
    const n = cursor.nextSibling;
    parent.removeChild(cursor);
    cursor = n;
  }
  part.slots = next;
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
      const name = part.name!;
      if (part.whole) {
        const v = values[part.i];
        if (part.prev === v) continue;
        part.prev = v;
        if (v == null || v === false) el.removeAttribute(name);
        else el.setAttribute(name, v === true ? "" : String(v));
      } else {
        const holes = part.holes!;
        const strs = part.strs!;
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
      if (v) part.el!.setAttribute(part.name!, "");
      else part.el!.removeAttribute(part.name!);
      continue;
    }
    const v = values[part.i] as EventListener | null | undefined | false;
    if (v === part.handler && part.prev !== NO_VAL) continue;
    part.prev = v;
    const el = part.el!;
    const name = part.name!;
    if (part.handler) el.removeEventListener(name, part.handler);
    part.handler = typeof v === "function" ? v : null;
    if (part.handler) el.addEventListener(name, part.handler);
  }

  for (let p = 0; p < parts.length; p++) {
    const part = parts[p];
    if (part.t !== 3 || !part.el) continue;
    const v = values[part.i];
    const el = part.el as any;
    const name = part.name!;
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
  const result = Object.assign(Object.create(htmlProto), {
    strings,
    values,
  }) as HtmlResult;
  branded.add(result);
  return result;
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
    const svg = isSvgContext(container as Node);
    inst = mountInst(result, svg);
    container.replaceChildren(...inst.nodes);
    views.set(container as Node, inst);
  }
  commitInst(inst, result.values);
}
