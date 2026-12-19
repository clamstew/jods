/**
 * Optional tagged-template HTML (`jods/html`).
 *
 * `html` returns `{ strings, values }`. `render(container, result)` mounts once
 * and updates drop zones in place when the same call-site `TemplateStringsArray`
 * is reused. Import from `jods/html` so unused apps pay 0 bytes elsewhere.
 */

export type HtmlResult = {
  readonly strings: TemplateStringsArray;
  readonly values: readonly unknown[];
};

type AttrPart = {
  t: 1;
  i: number;
  name: string;
  el: number;
  holes: number[];
  strs: string[];
  whole: boolean;
};

type BoundPart = {
  t: 0 | 2 | 3 | 4;
  i: number;
  name?: string;
  el?: number;
};

type TplPart = AttrPart | BoundPart;

type Compiled = {
  markup: string;
  parts: TplPart[];
};

type Slot =
  | { k: 0; n: Text }
  | { k: 1; n: Node }
  | { k: 2; inst: Inst };

type PartInst = {
  t: number;
  i: number;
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
};

const SVG_NS = "http://www.w3.org/2000/svg";
const NO_VAL = {};
const compiled = new WeakMap<TemplateStringsArray, Compiled>();
const views = new WeakMap<Node, Inst>();
const fragNodes = new WeakMap<DocumentFragment, Node[]>();

const isSkip = (v: unknown) =>
  v == null || v === true || v === false;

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
  let markup = "";
  let i = 0;
  let el = -1;
  // 0 text, 1 tag, 2 attr name, 3 after '=', 4 dq, 5 sq, 6 unquoted value
  let st = 0;
  let attrName = "";
  let attrEl = 0;
  let holes: number[] = [];
  let strs: string[] = [""];
  let pending = "";
  let closing = false;
  let raw = "";

  const pushStaticAttr = () => {
    markup += pending;
    pending = "";
  };

  const finishAttr = () => {
    if (!holes.length) {
      pushStaticAttr();
    } else {
      pending = "";
      const prefix = attrName[0];
      if (prefix === "?" || prefix === "." || prefix === "@") {
        parts.push({
          t: prefix === "?" ? 2 : prefix === "." ? 3 : 4,
          i: holes[0],
          name: attrName.slice(1),
          el: attrEl,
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
          el: attrEl,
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

  while (i < src.length) {
    if (src.charCodeAt(i) === 1) {
      const [idx, next] = holeIndex(src, i);
      i = next;
      if (st === 0) {
        parts.push({ t: 0, i: idx });
        markup += "<!--j" + idx + "--><!--/j" + idx + "-->";
      } else {
        if (st === 2) st = 6;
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
        st = 1;
        closing = src[i] === "/";
      }
      continue;
    }

    if (st === 1) {
      markup += c;
      if (c === ">") {
        if (!closing) {
          el++;
          const name = markup
            .slice(markup.lastIndexOf("<") + 1, -1)
            .trim()
            .split(/[\s/>]/)[0]
            .toLowerCase();
          if (
            name === "textarea" ||
            name === "title" ||
            name === "style" ||
            name === "script"
          ) {
            raw = name;
          }
        }
        st = 0;
      } else if (c === "/" && src[i] === ">") {
        markup += ">";
        i++;
        if (!closing) el++;
        st = 0;
      } else if (!closing && (c === " " || c === "\n" || c === "\t" || c === "\r")) {
        st = 2;
        pending = c;
        attrName = "";
      }
      continue;
    }

    if (st === 2) {
      if (c === "=") {
        pending += c;
        st = 3;
      } else if (c === ">") {
        if (attrName) finishAttr();
        else pushStaticAttr();
        markup += c;
        if (!closing) el++;
        st = 0;
      } else if (c === "/" && src[i] === ">") {
        if (attrName) finishAttr();
        else pushStaticAttr();
        markup += "/>";
        i++;
        if (!closing) el++;
        st = 0;
      } else if (c === " " || c === "\n" || c === "\t" || c === "\r") {
        if (attrName) finishAttr();
        pending += c;
        attrName = "";
      } else {
        if (!attrName) attrEl = el + 1;
        attrName += c;
        pending += c;
      }
      continue;
    }

    if (st === 3) {
      if (c === ">") {
        finishAttr();
        markup += c;
        if (!closing) el++;
        st = 0;
      } else if (c === " " || c === "\n" || c === "\t" || c === "\r") {
        pending += c;
        finishAttr();
        st = 2;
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
    if (c === " " || c === "\n" || c === "\t" || c === "\r") {
      pending += c;
      finishAttr();
      st = 2;
    } else if (c === ">") {
      finishAttr();
      markup += c;
      if (!closing) el++;
      st = 0;
    } else {
      pending += c;
      strs[strs.length - 1] += c;
    }
  }

  return { markup, parts };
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
    els.push(node as Element);
    for (let c = node.firstChild; c; c = c.nextSibling) walk(c, els, starts, ends);
  } else if (type === 8) {
    const d = (node as Comment).data;
    if (d[0] === "/" && d[1] === "j") ends.set(+d.slice(2), node as Comment);
    else if (d[0] === "j") starts.set(+d.slice(1), node as Comment);
  } else if (type === 11) {
    for (let c = node.firstChild; c; c = c.nextSibling) walk(c, els, starts, ends);
  }
}

function isSvgContext(node: Node | null | undefined): boolean {
  return !!node && (node as Element).namespaceURI === SVG_NS;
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
  return (
    !!v &&
    typeof v === "object" &&
    Array.isArray((v as HtmlResult).strings) &&
    Array.isArray((v as HtmlResult).values)
  );
}

function place(parent: Node, node: Node, cursor: Node | null): Node | null {
  if (node !== cursor) parent.insertBefore(node, cursor);
  else cursor = node.nextSibling;
  return cursor;
}

function removeSlot(slot: Slot): void {
  if (slot.k === 2) {
    const ns = slot.inst.nodes;
    for (let i = 0; i < ns.length; i++) ns[i].parentNode?.removeChild(ns[i]);
  } else {
    slot.n.parentNode?.removeChild(slot.n);
  }
}

function mountInst(
  result: HtmlResult,
  svg: boolean
): Inst {
  const c = getCompiled(result.strings);
  const frag = cloneMarkup(c.markup, svg);
  const parts = bind(c, frag);
  const nodes = Array.from(frag.childNodes);
  return { strings: result.strings, nodes, parts };
}

function commitChild(part: PartInst, value: unknown): void {
  const start = part.start!;
  const end = part.end!;
  const parent = start.parentNode!;
  const items: unknown[] = [];
  flatten(value, items);
  const prev = part.slots!;
  const next: Slot[] = [];
  const svg = isSvgContext(parent);

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const slot = prev[i];
    if (isHtmlResult(item)) {
      if (slot && slot.k === 2 && slot.inst.strings === item.strings) {
        commitInst(slot.inst, item.values);
        next.push(slot);
      } else {
        if (slot) removeSlot(slot);
        const inst = mountInst(item, svg);
        for (let n = 0; n < inst.nodes.length; n++) {
          parent.insertBefore(inst.nodes[n], end);
        }
        commitInst(inst, item.values);
        next.push({ k: 2, inst });
      }
    } else if (item instanceof Node) {
      if (slot && slot.k === 1 && slot.n === item) next.push(slot);
      else {
        if (slot) removeSlot(slot);
        next.push({ k: 1, n: item });
      }
    } else {
      const text = String(item);
      if (slot && slot.k === 0) {
        if (slot.n.data !== text) slot.n.data = text;
        next.push(slot);
      } else {
        if (slot) removeSlot(slot);
        next.push({ k: 0, n: document.createTextNode(text) });
      }
    }
  }
  for (let i = items.length; i < prev.length; i++) removeSlot(prev[i]);

  let cursor: Node | null = start.nextSibling;
  for (let i = 0; i < next.length; i++) {
    const slot = next[i];
    if (slot.k === 2) {
      const ns = slot.inst.nodes;
      for (let n = 0; n < ns.length; n++) cursor = place(parent, ns[n], cursor);
    } else {
      cursor = place(parent, slot.n, cursor);
    }
  }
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
    // event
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
    if (part.t !== 3) continue;
    const v = values[part.i];
    if (part.prev === v) continue;
    part.prev = v;
    const el = part.el as any;
    const name = part.name!;
    if (el[name] !== v) el[name] = v;
  }
}

function clearInst(inst: Inst): void {
  for (let i = 0; i < inst.nodes.length; i++) {
    inst.nodes[i].parentNode?.removeChild(inst.nodes[i]);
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
  return { strings, values };
}

/**
 * Mount `result` into `container`, or update drop zones in place when the same
 * call-site template is rendered again. Preserves DOM nodes, focus, and input
 * state. Remounts if `container` was cleared externally.
 */
export function render(container: ParentNode, result: HtmlResult): void {
  let inst = views.get(container as Node);
  const detached =
    !!inst &&
    inst.nodes.length > 0 &&
    inst.nodes[0].parentNode !== container;

  if (!inst || inst.strings !== result.strings || detached) {
    if (inst && !detached) clearInst(inst);
    if (!detached) {
      if (typeof container.replaceChildren === "function") {
        container.replaceChildren();
      } else {
        while (container.firstChild) container.removeChild(container.firstChild);
      }
    }
    const svg = isSvgContext(container as Node);
    inst = mountInst(result, svg);
    for (let i = 0; i < inst.nodes.length; i++) {
      container.appendChild(inst.nodes[i]);
    }
    views.set(container as Node, inst);
  }
  commitInst(inst, result.values);
}
