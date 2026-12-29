/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * `html` from this entry adopts matching server HTML when `JodsElement` sets
 * `static hydrate = true`. Import `html` from here in those components.
 * Apps that do not hydrate keep `jods/html`. After the walk, updates use `jods/html`.
 */

import { HOME, Inst, ROOT, Result, SHOWN, flat, getTemplate, inSvg, render as paint, type HtmlValue } from "./runtime";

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

/**
 * Takes over the nodes of the page that show `result`: those in `parent`, from `from` up to `stop`.
 * own: the first of its own nodes, when it stands in a hole. Without it, `parent` has nothing else.
 * Gives [the Inst, the next node], or nothing when the nodes are other ones.
 */
const adopt = (result: any, parent: any, from: any, stop: any, own?: Node[]): any => {
  const { strings, values } = result, t = getTemplate(strings, inSvg(parent)), at: any[] = []; // at: the node of each part
  // walk: goes through the children of a node of the template and those of a node of the page. ln: where
  // it is on the page. mine: gets the nodes. Gives the next node, or false
  const walk = (proto: any, live: any, ln: any, stop: any, mine: Node[]): any => {
    for (let p = proto.firstChild; p; p = p.nextSibling) {
      const part = t.parts.find((x) => x.el === p);
      let node: any;
      if (part && !part.t) {
        const taken = takeHole(part.g ? part.g(values) : values[part.i], live, ln, stop, p.nextSibling);
        if (!taken) return false;
        [ln, node] = taken;
      } else if (p.nodeType === 3 && !p.data.trim()) continue;
      else {
        node = skip(ln, stop, p.nodeType === 8 ? p.data : undefined);
        if (!node || node === stop || node.nodeType !== p.nodeType) return false;
        if (p.nodeType === 1) {
          if (node.localName !== p.localName) return false;
          const rest = walk(p, node, node.firstChild, null, []);
          if (rest === false || skip(rest, null)) return false;
        } else if (node.data !== p.data) {
          // The HTML parser made one text of this one and the next.
          if (p.nodeType === 8 || !node.data.startsWith(p.data)) return false;
          node.splitText(p.data.length);
        }
        ln = node.nextSibling;
      }
      mine.push(node);
      t.parts.forEach((x, i) => x.el === p && (at[i] = node));
    }
    return ln;
  };
  const n = own || [], next = walk(t.root.parentNode || t.root, parent, from, stop, n);
  if (next === false || (!own && skip(next, stop))) return;
  const inst = Object.assign(Object.create(Inst.prototype), { t, s: strings, k: values[t.key] ?? undefined, v: [], n, at });
  inst.set(values, 1);
  return [inst, next];
};

const takeText = (want: string, parent: any, ln: any, stop: any, bound: any): any => {
  let node: any = ln?.nodeType === 3 && ln !== stop ? ln : null;
  if (!node) parent.insertBefore((node = txt(want)), ln || stop);
  else if (bound?.nodeType === 3 && bound.data && node.data !== want && node.data.endsWith(bound.data)) {
    const cut = node.data.length - bound.data.length;
    if (cut) ln = node.splitText(cut);
    else parent.insertBefore((node = txt("")), ln);
  } else {
    if (want && node.data !== want && node.data.startsWith(want)) node.splitText(want.length);
    ln = node.nextSibling;
  }
  return [ln, node];
};

/**
 * Takes over what the server put into a hole. bound: the node of the template after the hole.
 * Gives [the next node, the text node of the hole], or nothing.
 */
const takeHole = (value: any, parent: any, from: any, stop: any, bound: any): any => {
  if (value == null || typeof value !== "object") {
    const want = value == null || typeof value === "boolean" ? "" : String(value); // want: text this hole should show
    return takeText(want, parent, skip(from, stop, want && !want.trim() ? 1 : undefined), stop, bound);
  }
  let ln = skip(from, stop);
  const end: any = txt(""); // end: empty text node after the hole content
  end[SHOWN] = [];
  for (const item of flat(value)) {
    ln = skip(ln, stop);
    if (item instanceof Result) {
      // It starts with a node of its own, so other rows can go in front of it.
      const nested = adopt(item, parent, ln, stop, [parent.insertBefore(txt(""), ln || stop)]);
      if (!nested) return;
      end[SHOWN].push(nested[0]);
      ln = nested[1];
    } else {
      if (ln === item) ln = ln.nextSibling;
      end[SHOWN].push((item[HOME] = { n: [item] }));
    }
  }
  parent.insertBefore(end, ln || stop);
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
  // The first drawing takes over what is there already. If that is something else, it is replaced.
  r[jodsRender] = (root: any) => {
    const made = root[ROOT] === undefined && root.firstChild && adopt(r, root, root.firstChild, null);
    if (made) root[ROOT] = made[0];
    else paint(root, r);
  };
  return r;
}
