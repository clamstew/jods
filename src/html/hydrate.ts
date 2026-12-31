/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * `html` from this entry takes over the HTML that a server sent: the first drawing keeps its elements, with what
 * someone typed into them already. If the HTML is of another template, it is replaced.
 * Without HTML from a server, `jods/html` does the same with less code.
 */

import { HOME, Inst, ROOT, Result, SHOWN, flat, getTemplate, inSvg, render as paint, type HtmlValue } from "./runtime";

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
 * A place among the nodes that the server sent for `p`. n: the next of them. b: the text in front of it that nothing
 * has taken yet, with a space at both ends. o: the server had another value here, so there can be more text than we
 * look for. m: the nodes of the app.
 */
type Place = { p: any; n: any; b: string; o?: unknown; m: Set<any> };

const spaces = (s: string): string => s.replace(/\s+/g, " ");
const put = (at: Place, node: any): any => at.p.insertBefore(node, at.n);

/** Adds the nodes of the app that are among the values to `m`. */
const mine = (v: any, m: Set<any>): Set<any> => {
  if (v instanceof Result) mine((v as any).values, m);
  else if (Array.isArray(v)) v.forEach((x) => mine(x, m));
  else if (v?.nodeType) m.add(v);
  return m;
};

/** Takes the texts and the comments of the server away, up to the next element or `stop`. Is all of it known? */
const clear = (at: Place, stop?: any): unknown => {
  let more = "";
  for (let n: any; (n = at.n) && n !== stop && n.nodeType !== 1; n.remove()) {
    at.n = n.nextSibling;
    if (n.nodeType === 3) more += n.data;
  }
  if (more) at.b = spaces(` ${more} `); // once: there can be thousands of values in one text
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
  let w = spaces(want), has = at.b;
  if (!fixed) {
    w = w.trim();
    has = has.trimStart();
    const same = w && has.startsWith(w);
    if (same) at.b = has.slice(w.length);
    // "1" now, and "12" or "1.50" on the server: another number. "Save" now, and "Saved" on the server: another template.
    at.o ||= !same || /^[.,:]?\d/.test(at.b);
  } else if (w.trim()) {
    // With its spaces: " read" is not in "3 unread". In front of it is only what another value explains.
    const i = has.indexOf(w);
    if (i < 0 || (!at.o && has.slice(0, i).trim())) return;
    at.b = has.slice(i + w.trimEnd().length);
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
      // A node of the app. Is it there already? Then it stays where it is: moved, a field would lose the focus
      const known = clear(at, item);
      if (at.n !== item) put(at, item);
      else if (known) pass(at);
      else return;
      c = item[HOME] = { n: [item] };
    }
    if (!c) return;
    shown.push(c);
  }
  const end = put(at, document.createTextNode(""));
  end[SHOWN] = shown;
  return end;
};

/** Does a field of the server show something else than at the start? Then somebody was faster than our script. */
const typed = (el: any, n: string): boolean => {
  const all = [...(el.options || [])];
  return el[n] !== (el.options
    ? (all.filter((o) => o.defaultSelected).pop() || (el.multiple ? 0 : all.find((o) => !o.disabled)))?.value ?? ""
    : el["default" + n[0].toUpperCase() + n.slice(1)] ?? el[n]);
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
        // <table>${rows}</table>: the browser puts a <tbody> around the rows that a server sends
        if (p.localName === "tr" && at.p.localName === "table" && clear(at) && at.n?.localName === "tbody" && !at.n.nextElementSibling) at.n = (at.p = at.n).firstChild;
        if (!clear(at) || (node = at.n)?.localName !== p.localName || at.m.has(node)) return;
        const inside: Place = { p: node, n: node.firstChild, b: "", m: at.m };
        // Empty in the template: what the server put into a <textarea> is its value, into a component what that renders, and `.innerHTML=` or `.textContent=` say what is in it
        if ((p.firstChild || !(/-|^textarea$/.test(p.localName) || t.parts.some((x) => x.el === p && x.t === "." && /^inner|^textC/.test(x.n)))) && (!walk(p, inside) || !clear(inside) || inside.n)) return;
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
    const n = root[ROOT] === undefined && root.firstChild, sent = n && root.firstElementChild, el = root.host || root;
    if (sent && early(el)) return void el.update();
    if (n) {
      root[ROOT] = null; // once: after an error, or when a setter in here draws this place again, all of it is new
      const made = adopt(r, { p: root, n, b: "", m: mine(values, new Set()) });
      if (root[ROOT]) return;
      if (made) return void (root[ROOT] = made);
    }
    if (sent) (html as any).miss?.(root); // see html-hydrate.dev.ts
    paint(root, r);
  };
  return r;
}
