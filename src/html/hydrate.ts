/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * `html` from this entry takes over the HTML that a server sent: the first drawing keeps its elements, with what
 * someone typed into them already. If the HTML is of another template, it is replaced.
 * Without HTML from a server, `jods/html` does the same with less code.
 */

import { HOME, Inst, ROOT, Result, SHOWN, flat, getTemplate, inSvg, render as paint, type HtmlValue } from "./runtime";

/** Shows `result` in `root`, as `render` of `jods/html` does. */
export const render: (root: ParentNode, result: HtmlResult) => void = paint as never; // paint: 5.0 render

export type { HtmlValue };

/** `Symbol.for("jods.render")` */
const jodsRender: unique symbol = Symbol.for("jods.render") as never;

export type HtmlResult = {
  readonly strings: TemplateStringsArray;
  readonly values: readonly unknown[];
  [jodsRender](root: ParentNode): void;
};

/**
 * A place among the nodes that the server sent for `p`. n: the next of them. b: the text in front of it that nothing
 * has taken yet. o: the server had another value here, so there can be more text than we look for.
 */
type Place = { p: any; n: any; b: string; o?: unknown };

const words = (s: string): string => s.replace(/\s+/g, " ").trim();
const put = (at: Place, node: any): any => at.p.insertBefore(node, at.n);

/** Takes the texts and the comments of the server away, up to the next element. Is all of it known? */
const clear = (at: Place): unknown => {
  let more = "";
  for (let n: any; (n = at.n) && n.nodeType !== 1; n.remove()) {
    at.n = n.nextSibling;
    if (n.nodeType === 3) more += n.data;
  }
  if (more) at.b = words(more); // once: there can be thousands of values in one text
  return at.o || !at.b.trim();
};

/** Goes past the next element. */
const pass = (at: Place): void => {
  at.n = at.n.nextSibling;
  at.b = "";
  at.o = 0;
};

/** The node that shows `want`. fixed: it is a text of the template, so the server has to have it too. */
const takeText = (at: Place, want: string, fixed?: boolean): any => {
  const n = at.n;
  if (!at.b && n?.nodeType === 3 && n.data === want) {
    at.n = n.nextSibling;
    return n; // just that text: it stays, and so does what someone has selected in it
  }
  clear(at);
  const has = at.b.trimStart(), w = words(want), i = fixed ? has.indexOf(w) : +!has.startsWith(w), rest = has.slice(i + w.length);
  if (!fixed) {
    // "1" now, and "12" or "1.50" on the server: another number. "Save" now, and "Save…" on the server: another template.
    at.o ||= i || !w || /^[.,:]?\w/.test(rest);
    if (!i) at.b = rest;
  } else if (w) {
    if (i < 0) return;
    at.b = rest;
    at.o = 0;
  }
  return put(at, document.createTextNode(want));
};

/** Takes over what the server put into a hole, and gives the text node of the hole. */
const takeHole = (at: Place, value: any): any => {
  if (value == null || typeof value !== "object") return takeText(at, value == null || typeof value === "boolean" ? "" : String(value));
  const shown: any[] = [];
  for (const item of flat(value)) {
    let c: any;
    if (item instanceof Result) c = adopt(item, at, true);
    else {
      // A node of the app: it can be the one on the page
      const known = clear(at);
      if (at.n === item) {
        if (!known) return;
        pass(at);
      }
      c = put(at, item)[HOME] = { n: [item] };
    }
    if (!c) return;
    shown.push(c);
  }
  const end = put(at, document.createTextNode(""));
  end[SHOWN] = shown;
  return end;
};

/**
 * Makes the Inst of `result` with the elements that the server sent. Everything else is new, so the page is what
 * `jods/html` draws, whatever space and comments the server had. Its texts only say if this is the same template:
 * nothing comes back when it is not, and then the caller draws all of it.
 */
const adopt = (result: any, at: Place, nested?: boolean): any => {
  const { strings, values } = result, t = getTemplate(strings, inSvg(at.p)), els: any[] = [], own: Node[] = []; // els: the node of each part
  const walk = (proto: any, at: Place, mine?: Node[]): any => {
    for (let p = proto.firstChild; p; p = p.nextSibling) {
      const hole = t.parts.find((x) => x.el === p && !x.t);
      let node: any;
      if (hole) node = takeHole(at, hole.g ? hole.g(values) : values[hole.i]);
      else if (p.nodeType === 3) node = takeText(at, p.data, true);
      else if (p.nodeType === 8) node = put(at, p.cloneNode());
      else {
        if (!clear(at) || (node = at.n)?.localName !== p.localName) return;
        const inside: Place = { p: node, n: node.firstChild, b: "" };
        // Empty in the template: what the server put into a <textarea> is its value, and into a component what that renders
        if ((p.firstChild || !/-|^textarea$/.test(p.localName)) && (!walk(p, inside) || !clear(inside) || inside.n)) return;
        pass(at);
      }
      if (!node) return;
      mine?.push(node);
      t.parts.forEach((x, i) => x.el === p && (els[i] = node));
    }
    return true;
  };
  if (!walk(t.root.parentNode || t.root, at, own) || (!nested && (!clear(at) || at.n))) return;
  if (nested && !own[0]) own.push(put(at, document.createTextNode(""))); // it needs a node to have a place among others
  const inst = Object.assign(Object.create(Inst.prototype), { t, s: strings, k: values[t.key] ?? undefined, v: [], n: own, at: els });
  inst.set(values, 1);
  return inst;
};

/**
 * What `render()` of an element returns. `null`, `undefined` and `false` show nothing.
 *
 * A render sets `.value` when the field shows something else, so keep what is typed in a store,
 * or a later render puts the old text back.
 */
export function html(strings: TemplateStringsArray, ...values: HtmlValue[]): HtmlResult {
  const r: any = new Result(strings, values);
  // The first drawing takes over what is there already. If that is something else, it is replaced.
  r[jodsRender] = (root: any) => {
    const n = root[ROOT] === undefined && root.firstChild, sent = n && root.firstElementChild, made = n && adopt(r, { p: root, n, b: "" });
    if (made) return void (root[ROOT] = made);
    if (process.env.NODE_ENV !== "production" && sent)
      console.warn(`[jods/html] <${(root.host || root).localName}>: the HTML of the server did not match the template, so it was replaced.`);
    paint(root, r);
  };
  return r;
}
