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
    } else if (keep !== 1 && (n.nodeType === 3 ? !n.data.trim() : n.nodeType === 8 && n.data !== keep)) n = n.nextSibling; // 1: for a text, drop the markers only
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
    // after: the text behind p, which the HTML parser made one with the text of p. "" when it is not known:
    // the text of a hole, or behind a row. Nothing when no text can be there.
    const after = (n: any) => (n ? (n.nodeType === 3 ? n.data : null) : own && live === parent ? "" : null);
    for (let p = proto.firstChild; p; p = p.nextSibling) {
      const hole = t.parts.find((x) => x.el === p && !x.t), next = after(p.nextSibling);
      let node: any;
      if (hole) {
        const taken = takeHole(hole.g ? hole.g(values) : values[hole.i], live, ln, stop, next);
        if (!taken) return false;
        [ln, node] = taken;
      } else if (p.nodeType === 3) {
        // Space between two elements stays as the server sent it. Next to a text it has to be there.
        const space = !p.data.trim();
        if (!p.data || (space && next == null && after(p.previousSibling) == null)) continue;
        node = skip(ln, stop, 1);
        if (node?.nodeType === 3 && node !== stop && node.data.startsWith(p.data)) {
          if (node.data !== p.data) node.splitText(p.data.length);
          ln = node.nextSibling;
        } else if (space) node = live.insertBefore(txt(p.data), (ln = node) || stop);
        else return false; // another template
      } else {
        node = skip(ln, stop, p.nodeType === 8 ? p.data : undefined);
        if (!node || node === stop || node.nodeType !== p.nodeType) return false;
        if (p.nodeType === 1) {
          if (node.localName !== p.localName) return false;
          const rest = walk(p, node, node.firstChild, null, []);
          if (rest === false || skip(rest, null)) return false;
        } else if (node.data !== p.data) return false;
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

/**
 * Finds the text of a hole on the page: it ends where the text `after` it starts. The server can have had
 * another value, so the node shows `want` from now on. Gives [the next node, the text node].
 */
const takeText = (want: string, parent: any, from: any, stop: any, after: any): any => {
  const node = skip(from, stop, 1);
  let cut = 0;
  if (node?.nodeType === 3 && node !== stop) {
    cut = node.data.startsWith(want) ? want.length : 0;
    if (after !== "") cut = after ? node.data.indexOf(after, cut) : -1;
  }
  if (!cut) return [node, parent.insertBefore(txt(want), node || stop)]; // nothing of it is there
  if (cut > 0 && cut < node.data.length) node.splitText(cut);
  if (node.data !== want) node.data = want;
  return [node.nextSibling, node];
};

/**
 * Takes over what the server put into a hole. after: the text behind it.
 * Gives [the next node, the text node of the hole], or nothing.
 */
const takeHole = (value: any, parent: any, from: any, stop: any, after: any): any => {
  if (value == null || typeof value !== "object")
    return takeText(value == null || typeof value === "boolean" ? "" : String(value), parent, from, stop, after);
  let ln = from;
  const end: any = txt(""); // end: empty text node after the hole content
  end[SHOWN] = [];
  for (const item of flat(value)) {
    if (item instanceof Result) {
      // It starts with a node of its own, so other rows can go in front of it.
      const nested = adopt(item, parent, ln, stop, [parent.insertBefore(txt(""), ln || stop)]);
      if (!nested) return;
      end[SHOWN].push(nested[0]);
      ln = nested[1];
    } else if (skip((ln = skip(ln, stop, 1)), stop) === item) {
      // A node of the app. One that is not on the page yet comes with the first drawing.
      end[SHOWN].push((item[HOME] = { n: [item] }));
      ln = item.nextSibling;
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
    const there = root[ROOT] === undefined && root.firstChild, made = there && adopt(r, root, there, null);
    if (made) return void (root[ROOT] = made[0]);
    if (process.env.NODE_ENV !== "production" && there && root.textContent.trim())
      console.warn(`[jods/html] <${(root.host || root).localName}>: the HTML of the server did not match the template, so it was replaced.`);
    paint(root, r);
  };
  return r;
}
