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

const MARK = /^\/?j\w+#\d+$/; // MARK: SSR hole comment
const txt = (v: any): Text => document.createTextNode(v); // txt: make a text node

const skip = (n: any, stop: any, keep?: string | number): any => {
  // skip: drop markers and junk until a kept node. stop: end of this adopt range. keep: static comment to leave in place
  while (n && n !== stop) {
    if (n.nodeType === 8 && MARK.test(n.data)) {
      const gone = n.nextSibling; // gone: node after the marker, saved before remove
      n.remove();
      n = gone;
    } else if (n.nodeType - 3 ? n.nodeType === 8 && n.data !== keep : !n.data.trim() && keep != 1) n = n.nextSibling; // 1: keep whitespace in a text hole
    else break;
  }
  return n;
};

const adopt = (result: any, svg: any, parent: any, from: any, stop: any): any => {
  const t = getTemplate(result.strings, svg), partsAt = find(t, t.root); // t: parsed template; partsAt: proto nodes
  const at: any[] = [], own: Node[] = []; // at: part nodes; own: instance nodes
  const next = walk(t, t.root, parent, from, stop, partsAt, at, own, result.values, svg || inSvg(parent));
  if (next === false) return;
  const inst = new Inst(result, svg, 1, { root: 0, n: own, at });
  inst.set(result.values, 1);
  return [inst, next];
};

const walk = (t: any, protoParent: any, liveParent: any, from: any, stop: any, partsAt: any[], at: any[], own: Node[], values: readonly unknown[], svg: any): any => {
  let ln = from !== undefined ? from : liveParent.firstChild; // ln: live cursor. undefined: start of this parent. null: cursor already past the last child
  for (let proto = protoParent.firstChild; proto; proto = proto.nextSibling) { // proto: template node being matched
    const hole = partsAt.indexOf(proto);
    if (hole >= 0 && !t.parts[hole].t) {
      const taken = takeHole(hole, values[t.parts[hole].i], liveParent, ln, stop, proto, svg, at); // taken: [next live, anchor]
      if (!taken) return false;
      ln = taken[0];
      own.push(taken[1]);
    } else if (proto.nodeType !== 3 || proto.data.trim()) {
      ln = skip(ln, stop, proto.nodeType === 8 ? proto.data : undefined);
      if (proto.nodeType === 3) {
        if (ln?.nodeType !== 3 || ln === stop) return false;
        if (ln.data !== proto.data) {
          if (!ln.data.startsWith(proto.data)) return false;
          ln.splitText(proto.data.length);
        }
      } else if (proto.nodeType === 8) {
        if (ln?.nodeType !== 8 || ln === stop || ln.data !== proto.data) return false;
      } else {
        if (ln?.nodeType !== 1 || ln === stop || ln.localName !== proto.localName) return false;
        partsAt.forEach((node, i) => node === proto && (at[i] = ln));
        if (walk(t, proto, ln, undefined, null, partsAt, at, [], values, svg || inSvg(ln)) === false) return false;
      }
      own.push(ln);
      ln = ln.nextSibling;
    }
  }
  ln = skip(ln, stop);
  return from || stop ? ln : ln ? false : ln;
};

const takeText = (want: string, parent: any, ln: any, stop: any, bound?: any): any => {
  let node: any = ln?.nodeType === 3 && ln !== stop ? ln : null;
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
  const bound = proto.nextSibling; // bound: proto node after this hole
  if (value == null || typeof value !== "object") {
    const want = value == null || value === false || value === true ? "" : String(value); // want: text this hole should show
    const taken = takeText(want, parent, skip(from, stop, want && !want.trim() ? 1 : undefined), stop, bound); // taken: [next live, text node]
    at[part] = taken[1];
    return taken;
  }
  let ln = skip(from, stop);
  const items: any[] = [], shown: any[] = []; // items: flattened hole values; shown: bound nodes
  flat(value, items);
  for (const item of items) {
    ln = skip(ln, stop);
    if (item instanceof Result) {
      const nested = adopt(item, svg || inSvg(parent), parent, ln, stop);
      if (!nested) return;
      shown.push(nested[0]);
      ln = nested[1];
    } else if (item?.nodeType > 0) {
      if (ln === item) ln = ln.nextSibling;
      const slot = { n: item }; // slot: shown app node
      homes.set(item, slot);
      shown.push(slot);
    } else {
      const taken = takeText(item + "", parent, ln, stop);
      shown.push(taken[1]);
      ln = taken[0];
    }
  }
  ln = skip(ln, stop);
  let end: any; // end: empty text node after the hole content
  if (ln?.nodeType === 3 && ln !== stop && !ln.data) {
    end = ln;
    ln = ln.nextSibling;
  } else parent.insertBefore((end = txt("")), ln && ln !== stop ? ln : stop);
  at[part] = { end, c: shown };
  return [ln, end];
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
  r[jodsRender] = (root: ParentNode, hyd?: number) => {
    if (!hyd) return paint(root, r);
    const made = root.firstChild && adopt(r, inSvg(root as Node), root, undefined, null);
    if (!made) return paint(root, r), false;
    roots.set(root, made[0]);
    made[0].root = 0;
    return true;
  };
  return r;
}
