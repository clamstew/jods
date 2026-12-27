/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * `html` from this entry adopts matching server HTML when `JodsElement` sets
 * `static hydrate = true`. Import `html` from here in those components.
 * Apps that do not hydrate keep `jods/html`. After the walk, updates use `jods/html`.
 */

import { Inst, Result, find, flat, getTemplate, homes, inSvg, render as paint, roots, type HtmlValue } from "./runtime";

/** Shows `result` in `root`. After the first walk, this is the same update path as `jods/html`. */
export const render: (root: ParentNode, result: HtmlResult) => void = paint as never; // paint: 5.0 render

export type { HtmlValue };

/** `Symbol.for("jods.render")` */
const jodsRender: unique symbol = Symbol.for("jods.render") as never;
/** `Symbol.for("jods.hydrate")` */
const jodsHydrate: unique symbol = Symbol.for("jods.hydrate") as never;

export type HtmlResult = {
  readonly strings: TemplateStringsArray;
  readonly values: readonly unknown[];
  [jodsRender](root: ParentNode, hyd?: number): void | boolean;
};

const MARK = /^\/?j[a-z0-9]+#\d+$/i; // MARK: SSR hole comment
const txt = (v: any): Text => document.createTextNode(v); // txt: make a text node

const skip = (n: any, stop: any, keep?: string): any => {
  // skip: drop markers and junk until a kept node. stop: end of this adopt range. keep: static comment to leave in place
  while (n && n !== stop) {
    if (n.nodeType === 8 && MARK.test(n.data)) {
      const gone = n;
      n = n.nextSibling;
      gone.remove();
    } else if ((n.nodeType === 3 && !n.data.trim()) || (n.nodeType === 8 && n.data !== keep)) n = n.nextSibling;
    else break;
  }
  return n;
};

const adopt = (result: any, svg: any, parent: any, from: any, stop: any): any => {
  const t = getTemplate(result.strings, svg), holes = new Map(), partsAt = find(t, t.root); // t: parsed template; holes: content part index; partsAt: proto nodes
  t.parts.forEach((p, i) => p.t || holes.set(partsAt[i], i));
  const at: any[] = Array(t.parts.length), own: Node[] = []; // at: part nodes; own: instance nodes
  const next = walk(t, t.root, parent, from, stop, holes, partsAt, at, own, result.values, svg || inSvg(parent));
  if (next === false) return 0;
  const inst = new Inst(result, svg, 1, { root: 0, n: own, at });
  inst.set(result.values, 1);
  return { inst, next };
};

const walk = (t: any, protoParent: any, liveParent: any, from: any, stop: any, holes: Map<any, number>, partsAt: any[], at: any[], own: Node[], values: readonly unknown[], svg: any): any => {
  let ln = from || liveParent.firstChild; // ln: live cursor
  for (let proto = protoParent.firstChild; proto; proto = proto.nextSibling) { // proto: template node being matched
    const hole = holes.get(proto);
    if (hole != null) {
      const taken = takeHole(hole, values[t.parts[hole].i], liveParent, ln, stop, proto, svg, at); // taken: [next live, anchor]
      if (!taken) return false;
      ln = taken[0];
      own.push(taken[1]);
    } else if (!(proto.nodeType === 3 && !proto.data.trim())) {
      ln = skip(ln, stop, proto.nodeType === 8 ? proto.data : undefined);
      if (proto.nodeType === 3) {
        if (!ln || ln === stop || ln.nodeType !== 3) return false;
        if (ln.data !== proto.data) {
          if (!ln.data.startsWith(proto.data)) return false;
          ln.splitText(proto.data.length);
        }
      } else if (proto.nodeType === 8) {
        if (!ln || ln === stop || ln.nodeType !== 8 || ln.data !== proto.data) return false;
      } else {
        if (!ln || ln === stop || ln.nodeType !== 1 || ln.localName !== proto.localName) return false;
        partsAt.forEach((node, i) => node === proto && (at[i] = ln));
        if (walk(t, proto, ln, ln.firstChild, null, holes, partsAt, at, [], values, svg || inSvg(ln)) === false) return false;
      }
      own.push(ln);
      ln = ln.nextSibling;
    }
  }
  ln = skip(ln, stop);
  return from || stop ? ln : ln ? false : ln;
};

const takeText = (want: string, parent: any, ln: any, stop: any, bound?: any): any => {
  let node: any = ln && ln !== stop && ln.nodeType === 3 ? ln : null;
  if (node) {
    if (bound?.nodeType === 3 && bound.data && node.data !== want && node.data.endsWith(bound.data)) {
      const cut = node.data.length - bound.data.length;
      if (cut) {
        node.splitText(cut);
        ln = node.nextSibling;
      } else parent.insertBefore((node = txt("")), ln);
    } else {
      if (want && node.data !== want && node.data.startsWith(want)) node.splitText(want.length);
      ln = node.nextSibling;
    }
  } else parent.insertBefore((node = txt(want)), ln && ln !== stop ? ln : stop);
  return [ln, node];
};

const takeHole = (part: number, value: any, parent: any, from: any, stop: any, proto: any, svg: any, at: any[]): any => {
  let ln = skip(from, stop);
  const bound = proto.nextSibling; // bound: proto node after this hole
  if (value == null || typeof value !== "object") {
    const taken = takeText(value == null || value === false || value === true ? "" : String(value), parent, ln, stop, bound); // taken: [next live, text node]
    at[part] = taken[1];
    return taken;
  }
  const items: any[] = [], shown: any[] = []; // items: flattened hole values; shown: bound nodes
  flat(value, items);
  for (const item of items) {
    ln = skip(ln, stop);
    if (item instanceof Result) {
      const nested = adopt(item, svg || inSvg(parent), parent, ln, stop);
      if (!nested) return 0;
      shown.push(nested.inst);
      ln = nested.next ?? nested.inst.n[nested.inst.n.length - 1]?.nextSibling ?? 0;
    } else if (item?.nodeType > 0) {
      if (ln === item) ln = ln.nextSibling;
      const slot = { n: item }; // slot: shown app node
      homes.set(item, slot);
      shown.push(slot);
    } else {
      const taken = takeText(String(item), parent, ln, stop);
      shown.push(taken[1]);
      ln = taken[0];
    }
  }
  ln = skip(ln, stop);
  let end: any; // end: empty text node after the hole content
  if (ln && ln !== stop && ln.nodeType === 3 && !ln.data) {
    end = ln;
    ln = ln.nextSibling;
  } else parent.insertBefore((end = txt("")), ln && ln !== stop ? ln : stop);
  at[part] = { end, c: shown };
  return [ln, end];
};

const take = (container: ParentNode, result: Result): boolean => {
  if (!container.firstChild) return false;
  const made = adopt(result, inSvg(container as Node), container, null, null);
  if (!made) return false;
  roots.set(container, made.inst);
  made.inst.root = 0;
  return true;
};

/**
 * What `render()` of an element returns. `null`, `undefined` and `false` show nothing.
 *
 * A render sets `.value` when the field shows something else, so keep what is typed in a store,
 * or a later render puts the old text back.
 */
export function html(strings: TemplateStringsArray, ...values: HtmlValue[]): HtmlResult {
  const r: any = new Result(strings, values);
  r[jodsHydrate] = 1; // hyd: this result can adopt SSR nodes
  r[jodsRender] = (root: ParentNode, hyd?: number) => (hyd ? (take(root, r) ? true : (paint(root, r), false)) : paint(root, r));
  return r;
}
