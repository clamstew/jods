/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * `html` from this entry takes over the HTML that a server sent: the first drawing keeps its elements, with what
 * someone typed into them already. If the HTML is of another template, it is replaced.
 * Without HTML from a server, `jods/html` does the same with less code.
 */

import { HOME, Inst, ROOT, Result, SHOWN, flat, getTemplate, inSvg, text, render as paint, type HtmlValue } from "./runtime";

/** Like `render()` of `jods/html`. The first drawing keeps the elements that are there. */
export const render = (root: ParentNode, result: HtmlResult): void => ((result as any)?.[jodsRender] ? (result as any)[jodsRender](root) : paint(root as any, result as any));

export type { HtmlValue };

/** `Symbol.for("jods.render")` */
const jodsRender: unique symbol = Symbol.for("jods.render") as never;

export type HtmlResult = {
  readonly strings: TemplateStringsArray;
  readonly values: readonly unknown[];
  [jodsRender](root: ParentNode): void;
};

/**
 * A place among the nodes that the server sent. p: parent. n: the next of them. b: the text in front of it that nothing
 * has taken yet, with a space at both ends. o: the server had another value here, so there can be more text than we
 * look for.
 */
type Place = { p: any; n: any; b: string; o?: unknown }; // p: parent, n: next node, b: leftover text, o: other value

const put = (at: Place, node: any): any => at.p.insertBefore(node, at.n);

/** Nodes of the app in this hydrate pass, so that they are not taken for the elements of a template. */
let held = new WeakSet(); // held: those nodes, only for the pass that is running
const mine = (v: any): void => {
  if (v instanceof Result) mine((v as any).values);
  else if (Array.isArray(v)) v.forEach(mine);
  else if (v?.getRootNode) held.add(v); // not by `nodeType`: data can have one, and nothing is written into that
};

/** Takes the texts and the comments of the server away, up to the next element or `stop`. Is all of it known? */
const clear = (at: Place, stop?: any): unknown => {
  let more = "";
  for (let n: any; (n = at.n) && n !== stop && n.nodeType - 1; n.remove()) { // not an element: only 1 becomes 0
    at.n = n.nextSibling;
    if (n.nodeType === 3) more += n.data;
  }
  if (more) at.b = ` ${more} `.replace(/\s+/g, " "); // once: there can be thousands of values in one text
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
  const w = want.replace(/\s+/g, " "), word = w.trim(), i = at.b.indexOf(fixed ? w : word), known = i >= 0 && ((fixed && at.o) || !at.b.slice(0, i).trim());
  if (word && known) {
    at.b = at.b.slice(at.b.indexOf(word, i) + word.length);
    at.o = fixed ? 0 : at.o || /^[.,:]?\d/.test(at.b);
  } else if (!fixed) at.o = 1;
  else if (word) return;
  return put(at, document.createTextNode(want));
};

/** Takes over what the server put into a hole, and gives the text node of the hole. */
const takeHole = (at: Place, value: any): any => {
  if (value == null || typeof value !== "object") return takeText(at, value === true ? "" : text(value));
  const shown: any[] = [];
  for (const item of flat(value)) {
    let c: any;
    if (item instanceof Result) c = adopt(item, at, true);
    else {
      // A node of the app. Is it there already? Then it stays where it is: moved, a field would lose the focus
      if (clear(at, item) || at.n !== item) {
        if (at.n === item) pass(at);
        else put(at, item);
        c = item[HOME] = { n: [item] };
      }
    }
    if (!c) return;
    shown.push(c);
  }
  const end = put(at, document.createTextNode(""));
  end[SHOWN] = shown;
  return end;
};

/** Does a field of the server show something else than at the start? Then somebody was faster than our script. */
// A copy of a <select> has what the browser chooses at the start
const typed = (el: any, n: string): boolean =>
  el[n] !== (el.options ? el.cloneNode(1)[n] : el["default" + n[0].toUpperCase() + n.slice(1)] ?? el[n]);

/**
 * Makes the Inst of `result` with the elements that the server sent. Everything else is new, so the page is what
 * `jods/html` draws, whatever space and comments the server had. Its texts only say if this is the same template:
 * nothing comes back when it is not, and then the caller draws all of it.
 */
const adopt = (result: any, at: Place, nested?: boolean): any => {
  const { strings, values } = result, t = getTemplate(strings, inSvg(at.p)), els: any[] = [], own: Node[] = []; // els: the node of each part
  const walk = (proto: any, at: Place, mine?: Node[]): any => {
    for (let p = proto.firstChild; p; p = p.nextSibling) {
      const part = t.parts.find((x) => x.el === p);
      let node: any;
      if (p.nodeType === 3) node = part ? takeHole(at, part.g ? part.g(values) : values[part.i]) : takeText(at, p.data, true);
      else if (p.nodeType === 8) node = put(at, p.cloneNode());
      else {
        // <table>${rows}</table>: the browser puts a <tbody> around the rows that a server sends
        if (p.localName === "tr" && at.p.localName === "table" && clear(at) && at.n?.localName === "tbody" && !at.n.nextElementSibling) at.n = (at.p = at.n).firstChild;
        if (!clear(at) || (node = at.n)?.localName !== p.localName || held.has(node)) return;
        // Empty in the template: what the server put into a <textarea> is its value, into a component what that renders, and `.innerHTML=` or `.textContent=` say what is in it
        if ((p.firstChild || !(/-|^textarea$/.test(p.localName) || t.parts.some((x) => x.el === p && x.t === "." && /^inner|^textC/.test(x.n)))) && !walk(p, { p: node, n: node.firstChild, b: "" })) return;
        pass(at);
      }
      if (!node) return;
      mine?.push(node);
      t.parts.forEach((x, i) => x.el === p && (els[i] = node));
    }
    return (nested && mine) || (clear(at) && !at.n);
  };
  if (!walk(t.root.parentNode || t.root, at, own)) return;
  if (nested && !own[0]) own.push(put(at, document.createTextNode(""))); // it needs a node to have a place among others
  const inst: any = Object.create(Inst.prototype);
  inst.t = t;
  inst.s = strings;
  inst.k = values[t.key] ?? undefined;
  inst.n = own;
  inst.at = els;
  inst.set(values, 1, typed);
  return inst;
};

/**
 * Is this a component that waits for a prop from the one around it? A module that imports another one runs after it, so the
 * outer component is often defined a little later, in the same turn. Without the prop, this HTML would look like another template.
 */
const early = (el: any): unknown => {
  const all = el._pv && el.constructor.props;
  if (!all || LATE in el || Object.keys(all).every((k) => /str|nu|boo/.test(typeof all[k]) || k in el._pv)) return;
  for (let p = el; (p = p.parentNode || p.host); ) if (p.localName?.includes("-") && !customElements.get(p.localName)) return (el[LATE] = 1);
};
const LATE = Symbol(); // LATE: on a component: it has waited, once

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
    const n = root[ROOT] === undefined && root.firstChild, el = root.host || root;
    if (n) {
      if (root.firstElementChild && early(el)) return void el.update();
      root[ROOT] = null; // once: after an error, or when a setter in here draws this place again, all of it is new
      const was = held; // a setter can hydrate another root in here: keep the marks of this pass
      let made: any;
      try {
        held = new WeakSet(); // a new set: a node marked in an earlier root can be kept here
        mine(r);
        made = adopt(r, { p: root, n, b: "" });
      } finally {
        held = was;
      }
      if ((root[ROOT] ||= made)) return;
      if (root.firstElementChild) (html as any).miss?.(root); // see html-hydrate.dev.ts
    }
    paint(root, r);
  };
  return r;
}
