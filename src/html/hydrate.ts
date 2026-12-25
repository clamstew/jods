/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * `html` from this entry adopts matching server HTML when `JodsElement` sets
 * `static hydrate = true`. Import `html` from here in those components.
 * Apps that do not hydrate keep `jods/html`.
 */

import {
  END,
  MARKER,
  NO_VAL,
  busy,
  commitInst,
  flatten,
  getCompiled,
  homes,
  isNode,
  isSvgContext,
  keyOf,
  mountInst,
  onEvent,
  parse,
  views,
  type AttrPart,
  type Compiled,
  type HtmlValue,
  type Inst,
  type PartInst,
  type Proto,
  type Slot,
} from "./runtime";

export type { HtmlValue };

/** `Symbol.for("jods.render")` */
const jodsRender: unique symbol = Symbol.for("jods.render") as never;
/** `Symbol.for("jods.hydrate")`: this result can adopt SSR nodes. */
const jodsHydrate: unique symbol = Symbol.for("jods.hydrate") as never;

export type HtmlResult = {
  readonly strings: TemplateStringsArray;
  readonly values: readonly unknown[];
  [jodsRender](root: ParentNode, hyd?: number): void | boolean;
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
  [jodsHydrate] = 1; // hyd: this result can adopt SSR nodes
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

const isHtmlResult = (v: unknown): v is HtmlResult =>
  typeof (v as HtmlResult)?.[jodsRender] == "function";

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

/**
 * What `render()` of an element returns. `null`, `undefined` and `false` show nothing.
 *
 * A render sets `.value` when the field shows something else, so keep what is typed in a store,
 * or a later render puts the old text back.
 */
export function html(
  strings: TemplateStringsArray,
  ...values: HtmlValue[]
): HtmlResult {
  return new Result(strings, values);
}

/**
 * Shows `result` in `container`, outside of an element. The next call changes only what is
 * different, so focus and typed text stay.
 */
export function render(container: ParentNode, result: HtmlResult): void {
  if (!isHtmlResult(result)) {
    throw new TypeError("html`...` result required");
  }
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
        if ((busy.get(container) || result).strings !== result.strings)
          return void views.delete(container);
        views.set(container as Node, made);
        container.replaceChildren(...nodes);
      });
  } finally {
    const next = busy.get(container);
    busy.delete(container);
    if (next) render(container, next as HtmlResult);
  }
}
