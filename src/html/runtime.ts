/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * 5.0's single-text-node runtime, shared by `jods/html` and `jods/html/hydrate`.
 * Keep `jods/html` free of hydration: the walker lives in `hydrate.ts`.
 */
// Tagged templates. Each call site is parsed once, then cloned. A hole in the content becomes one
// empty text node: it shows a text itself, and anything else stands in front of it.
//
// `html` only keeps the texts and the values of a call. `parse` makes a Template of the texts. An Inst
// is one use of a Template on the page: `set` gets the next values and draws those that changed.

import { arrange } from "./arrange";

/** `Symbol.for("jods.render")` */
const jodsRender: unique symbol = Symbol.for("jods.render") as never;

type HtmlElementEvent = HTMLElementEventMap[keyof HTMLElementEventMap];
type UnionToIntersection<U> = (U extends unknown ? (event: U) => void : never) extends (event: infer I) => void ? I : never;

/**
 * Anything can go into a template. An event handler needs no types:
 * `e => state.draft = e.target.value`.
 */
export type HtmlValue =
  | ((event: UnionToIntersection<HtmlElementEvent> & { target: any; currentTarget: any; detail: any }) => unknown)
  // The rest is `unknown`, spelled so that it keeps the type of `event`.
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  | {}
  | null
  | undefined
  | void;

export type HtmlResult = {
  readonly strings: TemplateStringsArray;
  readonly values: readonly unknown[];
  [jodsRender](root: ParentNode): void;
};

/** Where a value goes. */
type Part = {
  i: number; // i: the number of the value
  t: string; // t: what it is: "" content, "." property, "@" event, "?" boolean attribute, any other letter an attribute
  n: any; // n: the name. For content: is it in an <svg>?
  g?: any; // g: makes the value out of all values. For several of them, for a text around one, and for an element with a key. lists: is one of them a list?
  live?: any; // live: what the field shows for a value, until someone types
  el: any; // el: its node in the template
  at?: boolean[]; // at: the way to its node in a clone. true: down to the first child, false: on to the next node
};
export type Template = {
  root: any; // root: is cloned for each use. An element, or a fragment when there are none or several nodes
  key: number; // key: the number of the value that is the key, or one that no value has
  parts: Part[]; // parts: properties are last, as `.value` of a <select> needs its options
  up: boolean; // up: it has a component, also one like <button is="my-button">
  field: boolean; // field: it has a field that follows the store until someone types
};
/** What a hole shows, one by one: an Inst, or { n: [node], root: node } for a node of the app. */
type Shown = any;

/** Stands for a value in the HTML of a template: `jods:0_` in a tag, `<!--jods:0_-->` elsewhere. A shorter one is not read the same way by happy-dom and linkedom. */
const MARK = /(?:<!--)?jods:(\d+)_(?:-->)?/g;
const templates = [new WeakMap<object, Template>(), new WeakMap<object, Template>()]; // for HTML, and for use in an <svg>
// What we keep on nodes. A name could be one that a component uses.
const HOME = Symbol(); // HOME: on a node of the app: what shows it now
const SHOWN = Symbol(); // SHOWN: on the text node of a hole: what it shows. On a fragment: what was in it
const ROOT = Symbol(), BUSY = Symbol(); // ROOT: on a container: its Inst. BUSY: it is drawing this result, or has to draw it next

/** Only `html` makes these, so `instanceof` tells a real result from data that merely has `strings` and `values`. */
export class Result {
  declare readonly strings: TemplateStringsArray;
  declare readonly values: readonly unknown[];
  constructor(strings: any, values: readonly unknown[]) {
    this.strings = strings;
    this.values = values;
  }
  [jodsRender](root: ParentNode): void {
    render(root, this);
  }
}
/**
 * What `render()` of an element returns. `null`, `undefined` and `false` show nothing.
 *
 * A render sets `.value` when the field shows something else, so keep what is typed in a store,
 * or a later render puts the old text back.
 *
 * ```ts
 * html`<ul>${notes.list.map(n => html`<li key=${n.id}>${n.text}</li>`)}</ul>
 *   <input .value=${note.text} @input=${e => note.text = e.target.value} />
 *   <button ?disabled=${!note.text} @click=${() => save(note)}>Save</button>`
 * ```
 */
export function html(strings: TemplateStringsArray, ...values: HtmlValue[]): HtmlResult {
  return new Result(strings, values);
}

const parse = (strings: TemplateStringsArray, svg: boolean): Template => {
  const code = strings
    .reduce((a, b, i) => a + "jods:" + (i - 1) + "_" + b)
    // A comment loses its values. In a tag, the `/` of a `/>` behind a value without quotes gets a space in front,
    // or it would be a part of the value. A value in a text becomes a comment: that can stand everywhere, also in a <table>.
    .replace(/(<!--[^]*?-->)|<\w(?:(["'])[^]*?\2|[^>])*|jods:\d+_/g, (x, off) =>
      off ? x.replace(MARK, "") : x[0] === "<" ? x.replace(/(jods:\S*)\/$/, "$1 /") : `<!--${x}-->`
    );
  const up = /<\w[^\s>]*-|\sis=/.test(code), all = document.createElement("template");
  all.innerHTML = svg ? `<svg>${code}</svg>` : code;

  /** Makes a Template of what is in `from`. */
  const build = (root: any, svg?: boolean): Template => {
    const parts: Part[] = [], late: Part[] = [];
    let key = strings.length, first = 1; // first: no element yet
    const box = svg ? root.firstChild : root;
    const hole = (i: number, parent: Node, g?: (v: readonly unknown[]) => unknown): Text => {
      const el = document.createTextNode("");
      parts.push({ i, t: "", n: inSvg(parent), g, el });
      return el;
    };
    const scan = (parent: any): void => {
      for (const node of [...parent.childNodes]) {
        if (node.nodeType === 1) {
          // The first element has the key of the template. Further inside, a new key makes the element
          // again: it gets a hole and a Template of its own.
          if (!first && node.getAttribute("key")?.replace(MARK, "") === "") {
            const alone = root.cloneNode();
            alone.append(parent.replaceChild(hole(0, parent, (v) => new Result(inner, v)), node));
            const inner = build(alone);
            continue;
          }
          for (const name of node.getAttributeNames()) { // not `attributes`: in a form that can be the field with that name
            if (name.includes("jods:")) throw new TypeError("html: a value cannot be an attribute name");
            const b = node.getAttribute(name).split(MARK), i = +b[1], t = name[0]; // b: texts and numbers of values in turns
            if (!b[1]) continue;
            node.removeAttribute(name);
            if (name === "key" && first && !b[3]) key = i;
            else {
              // The browser makes all letters of a name small.
              const real = strings[i].match(new RegExp(`(${name.replace(/\W/g, "\\$&")})\\s*=\\s*(?:"[^"]*|'[^']*|\\S*)$`, "i"))![1];
              const field = name === "value" && /^(input|textarea|select)$/.test(node.localName);
              (field || t === "." ? late : parts).push({
                i,
                t,
                n: real.replace(/^[.?@]/, ""),
                g: b.join("") !== b[1] && ((v: any) => b.map((x: any, i: number) => (i % 2 ? text(v[x]) : x)).join("")),
                live: field ? text : /^\?(checked|selected)$/.test(name) && Boolean,
                el: node,
              });
            }
          }
          first = 0;
          scan(node);
        }
        // Values in a comment are dropped. And in these elements: only text can stand there. In an <svg>,
        // a title and a style are like any other, and their names have small letters.
        else if (node.nodeType === 8 ? !node.data.startsWith("jods:") : /^[ST]/.test(parent.tagName))
          node.data = node.data.replace(MARK, "");
        else node.replaceWith(...node.data.split(MARK).flatMap((text: string, i: number) => (i % 2 ? hole(+text, parent) : text || [])));
      }
    };
    scan(box);
    if (svg) box.replaceWith(...box.childNodes);
    // What a hole shows stands in front of its text node, so a template never starts with a hole. Only
    // for a text it can: that goes into the node itself.
    if (root.firstChild?.data === "" && strings !== TEXT) root.prepend("");
    // Most rows are one element, and that is faster to insert than a fragment. Not with a component: it
    // could leave the page while it is inserted.
    const start = root.firstChild;
    if (!up && root.childNodes.length === 1) root = start;
    parts.push(...late);
    for (const p of parts) {
      p.at = [];
      for (let n = p.el, before; n !== start; n = before || n.parentNode) p.at.unshift(!(before = n.previousSibling));
    }
    return { root, key, parts, up, field: parts.some((p) => p.live) };
  };
  return build(all.content, svg);
};
const template = (s: any, svg: boolean): Template => {
  const all = templates[+svg];
  let t = s.parts ? s : all.get(s); // s.parts: it is the Template of an element with a key
  if (!t) all.set(s, (t = parse(s, svg)));
  return t;
};
const inSvg = (el: any): boolean => /svg$/.test(el.namespaceURI) && el.localName !== "foreignObject";

/** One use of a template. */
export class Inst {
  declare t: Template;
  declare s: object; // s: the texts it was made from
  declare k: any; // k: its key
  declare v: readonly any[]; // v: the values it shows
  declare root: any; // root: its nodes, until they are on the page
  declare n: Node[]; // n: its own nodes, without what its holes show
  declare at: any[]; // at: the node of each part
  declare e?: number; // e, w: see set()
  declare w?: any[];
  constructor(result: HtmlResult, svg: boolean, top?: number) {
    const t = (this.t = template(result.strings, svg)), root: any = (this.root = t.root.cloneNode(1));
    this.s = result.strings;
    this.k = result.values[t.key] ?? undefined;
    const own: Node[] = [];
    // One by one is much faster than [...root.childNodes].
    for (let n = root.nodeType === 11 ? root.firstChild : root; n; n = n.nextSibling) own.push(n);
    this.n = own; // the nodes of this drawing
    // It needs a node to have a place among others.
    if (!top && !this.n[0]) root.append((this.n[0] = document.createTextNode("")));
    this.at = t.parts.map((p) => p.at!.reduce((n: any, down) => (down ? n.firstChild : n.nextSibling), this.n[0]));
    // After the nodes are found: an element may add children of its own now.
    if (t.up && document.adoptNode) {
      document.adoptNode(root);
      (customElements as any).initialize?.(root);
      customElements.upgrade(root);
    }
    this.set(result.values, 1);
  }
  // One listener for all its events, which calls the function of the last drawing.
  handleEvent(e: any): void {
    const el = e.currentTarget, by = e.submitter;
    // A form that does not say where or how to send would only load the page again. `form.matches` can be its field with that name.
    if (by !== undefined && e.target == el && !["action", "method"].some((x) => el.hasAttribute(x) || by?.hasAttribute("form" + x))) e.preventDefault();
    this.v[this.t.parts.find((p, i) => p.t === "@" && this.at[i] === el && p.n === e.type)!.i].call(el, e);
  }
  /** Draws the values that are not the same as before. Gives 1 when it cannot, and then this has to be made again. first: all of them. typed: for the HTML of a server. Did somebody type into this field before our script was there? */
  set(v: readonly any[], first?: number, typed?: (el: any, n: string) => boolean): unknown {
    const old = this.v, w = (this.w ||= []), { parts, field } = this.t, all = first || this.e; // e: it ended with an error, so not every place shows what is in `v`
    // had: what the fields show now. Later the options of a <select> can be others, and then the browser chooses one of them by itself
    const had = field && !first && (all || v.some((x, i) => typeof x !== "function" && (x !== old[i] || Array.isArray(x)))) && parts.map((p, i) => p.live && this.at[i][p.n]);
    this.v = v;
    this.e = 1;
    for (let i = 0; i < parts.length; i++) {
      const { i: hole, t, n, g, live } = parts[i], el = this.at[i], was = !all && (g ? w[i + parts.length] : old[hole]); // was: not after an error, as the text of the old value can be the error
      let x = g ? (w[i + parts.length] = g(v)) : v[hole];
      const one = had && live && el.type === "select-one"; // where several can be chosen, `value` is only the first of them
      // A property is compared with what the element has now: someone may have typed. A list can have changed inside
      if (!all && t !== "." && x === was && !Array.isArray(x) && !x?.strings && !one) continue; // a list in the middle of a text is in `was` as it is now. A template can have a list in it, also one that is made only once
      if (t === "@") {
        const is = typeof x === "function";
        if (all || is !== (typeof was === "function")) el[is ? "addEventListener" : "removeEventListener"](n, this);
        continue;
      }
      if (!t) {
        if (!(first || el.parentNode || mend(this, parts[i], el)) || content(el, x, n)) return 1;
        continue;
      }
      if (t !== ".") {
        let a = t === "?" ? !!x : x;
        if (typeof a === "boolean" && !/^aria-/i.test(n)) a = a ? "" : null; // in aria-hidden, "true" and "false" are texts
        const stay = live && typed?.(el, n); // asked before the attribute is written
        if (process.env.NODE_ENV !== "production" && a != null && (n === "class" || n === "style") && (g ? `${a}`.includes("[object Object]") : a && typeof a == "object" && !Array.isArray(a)))
          checkAttrObject(this.s, hole, n);
        if (a == null) el.removeAttribute(n);
        else if (el.getAttribute(n) !== `${a}`) el.setAttribute(n, a); // the same address again would load a video or a frame again
        // What the field shows follows the store until someone types. It does again when the store has that text.
        // The browser can write a value in its own way, for example a colour in small letters, or an option can be missing. w: what it made of ours
        if (!live) continue;
        const own = had && had[i] !== live(was) && had[i] !== w[i];
        if (own && one && el[n] !== had[i]) el[n] = had[i]; // the options moved, and the choice moves with them, if it is still there
        if (own ? !one || el[n] === had[i] : stay) {
          w[i] = 0; // when someone chooses again what we showed before, it is not ours
          continue;
        }
        x = live(x);
        if (el.localName === "textarea") el.defaultValue = x;
      } else if (n === "value" && ("defaultValue" in el || el.localName === "select")) {
        x ??= ""; // not the word "undefined" in a field. In a <select>, this is the option for nobody
        // On the way to 1.05 there is "1." or "1.0", and -5 begins with a "-" that is no number. Who is in the field goes on from there, so it stays
        const now = el.value;
        if (typeof x === "number" && el.getRootNode().activeElement === el && (now ? Object.is(+now + 0, x + 0) : !x && (isNaN(x) || (was === was && el.validity?.badInput)))) x = now; // for "-" the value is "". A handler makes NaN or 0 of it. After NaN, a 0 comes from other code
      }
      const has = el[n], our = t === "." && n !== "value" && typeof x === "string" && typeof has === "string" && !el.localName.includes("-");
      // The browser can write our text in its own way, for example HTML or an address. If that is still there, it stays: all of the HTML would be new, and a frame loads again. An element of an app gets it each time
      if (has !== x && (has === has || x === x || el.getRootNode().activeElement !== el) && !(our && (((all || x === was) && el.getAttribute(n) === x) || (w[i]?.[0] === x && has === w[i][1])))) {
        if (n === "value") setValue(el, x);
        else el[n] = x;
        const now = our && el[n];
        w[i] = our && now !== x && now !== has && [x, now]; // our text, and what became of it. Not if the setter did nothing: `.hash` of a link, before the link is on the page
      }
      if (live) w[i] = el[n];
    }
    this.e = 0;
  }
}
const text = (v: any): any => (v == null || v === false ? "" : String(v));
const saidAttr = new WeakMap<object, Set<number>>(); // saidAttr: class/style object hints already given, by template site
/** An object in class= or style= becomes "[object Object]". Say so once per site. */
function checkAttrObject(strings: object, hole: number, name: string): void {
  let holes = saidAttr.get(strings);
  if (!holes) saidAttr.set(strings, (holes = new Set()));
  if (holes.has(hole)) return;
  holes.add(hole);
  console.warn(
    name === "style"
      ? '[jods/html] style= got an object, which becomes style="[object Object]". Pass a string, for example style="width: ${n}px".'
      : '[jods/html] class= got an object, which becomes class="[object Object]". Pass a string of class names, for example class=${on ? "btn active" : "btn"}.'
  );
}
const setValue = (el: any, value: any): void => {
  const old = "" + el.value, { selectionStart: a, selectionEnd: b, selectionDirection: d } = el;
  el.value = value;
  // Not every input type has a selection. A caret at the end stays at the end.
  if (a == null || a === old.length || el.getRootNode().activeElement !== el) return;
  // The caret stays behind the same text, or in front of the same text. If both changed, it goes behind the same letters, one by one.
  const now = el.value, move = (at: number): number => {
    if (!now.startsWith(old.slice(0, at)) && now.endsWith(old.slice(at))) return now.length - old.length + at;
    let to = 0;
    for (let i = 0; i < at; i++) to += now.slice(to, to + 4).indexOf(old[i]) + 1 || 1;
    return to;
  };
  el.setSelectionRange?.(move(a), move(b), d);
};

const TEXT: any = ["", ""]; // TEXT: a template for a text in a list. It is only the text node of the hole
/** The values of a hole, one by one: results and nodes. A text becomes a result that shows it. */
const flat = (v: any): any[] => {
  // Most lists have nothing but results.
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) if (!(v[i] instanceof Result)) return v.flatMap(flat);
    return v;
  }
  return v == null || typeof v === "boolean" ? []
    : v.nodeType === 11 ? (v.firstChild ? (v[SHOWN] = [...v.childNodes]) : v[SHOWN] || [])
    : [v.nodeType > 0 || v instanceof Result ? v : new Result(TEXT, [String(v)])];
};
const same = (c: Shown, v: any): any =>
  v.nodeType ? v[HOME] === c && v.parentNode : c.s === v.strings && Object.is(c.k, v.values[c.t.key] ?? undefined);
/** If `c` is what shows `v` already, it gets the new values. */
const update = (c: Shown, v: any): any => same(c, v) && (v.nodeType || !c.set(v.values));
const first = (c: Shown): any => c.n[0];
/**
 * Calls `fn` with the nodes of `c`: with those in `parent`, as a component can take itself away, or
 * with all. When `c` is new, with everything at once: a component finds the rest of its row when it connects.
 */
const nodes = (c: Shown, fn: (n: any) => void, parent?: any): void => {
  if (c.root) {
    fn(c.root);
    c.root = 0;
  } else
    for (const n of c.n) {
      n[SHOWN]?.forEach((x: Shown) => nodes(x, fn, parent));
      // Another hole may have taken it since.
      if ((!parent || n.parentNode === parent) && (n[HOME] || c) === c) fn(n);
    }
};
/**
 * A browser that translates the page puts a <font> in the place of each text, and nobody sees what we write into our text node then.
 * So the one of a hole goes back. The way to it is the same as in the template, without what the holes show.
 */
const mend = ({ n, at }: Inst, p: Part, end: any): unknown => {
  const shown = new Set(), own = (x: any): any => (shown.has(x) ? own(x.nextSibling) : x);
  nodes({ n: at }, (x) => at.includes(x) || shown.add(x));
  const font = p.at!.reduce((x: any, down) => own(down ? x?.firstChild : x?.nextSibling), n[0]);
  return font?.localName === "font" && !font.replaceWith(end);
};
/** Shows `value` in front of `end`, the text node of a hole. */
const content = (end: any, value: any, svg: boolean): unknown => {
  if ((value?.m || end.m)?.(end, svg, value)) return;
  const old: Shown[] = end[SHOWN] || [], one = value == null || typeof value !== "object";
  end.data = one && value !== true ? text(value) : "";
  if (one && !old[0]) return;
  const list = one ? [] : flat(value), parent = end.parentNode;
  let a = 0, b = old.length, e = list.length;
  if (!e) {
    if (b) {
      if (!parent) return 1;
      if (
        b > 1 &&
        parent.firstChild === first(old[0]) &&
        parent.lastChild === end &&
        parent.childNodes.length === b + 1 &&
        old.every((c: any) => c.t && !c.t.up && c.n.length === 1 && !c.n[0][SHOWN] && c.n[0].parentNode === parent && (c.n[0][HOME] || c) === c)
      ) {
        parent.textContent = "";
        parent.appendChild(end);
      } else for (const c of old) nodes(c, (n) => (c.s?.parts ? n.replaceWith() : n.remove()));
      end[SHOWN] = [];
    }
    if (one) content(end, value, svg);
    return;
  }
  const move = (c: Shown, before: Node | null): void =>
    nodes(c, (n) => parent[parent.moveBefore && n.parentNode === parent ? "moveBefore" : "insertBefore"](n, before), parent);
  // What is the same at the start and at the end stays where it is. Cross-swaps move in place without Map/LIS.
  while (a < b && a < e) {
    if (update(old[a], list[a])) a++;
    else if (old[b - 1].k != null && update(old[b - 1], list[e - 1])) {
      b--;
      e--;
    } else if (
      old[a].k != null &&
      old[b - 1].k != null &&
      same(old[a], list[e - 1]) &&
      same(old[b - 1], list[a]) &&
      parent &&
      (parent.moveBefore || !parent.contains(parent.getRootNode().activeElement)) &&
      first(old[a]).parentNode === parent &&
      first(old[b - 1]).parentNode === parent &&
      (!old[b] || first(old[b]).parentNode === parent)
    ) {
      const ca = old[a], cb = old[b - 1];
      // Only swap when both rows can be patched. A failed update() must rebuild on the general path.
      if (update(ca, list[e - 1]) && update(cb, list[a])) {
        const afterB = old[b] ? first(old[b]) : end;
        move(cb, first(ca));
        if (a + 1 < b - 1) move(ca, afterB);
        old[a] = cb;
        old[b - 1] = ca;
        a++;
        b--;
        e--;
      } else break;
    } else break;
  }
  if (a === b && a === e) return;
  if (!parent) return 1; // someone took the text node away, for example a browser that translates the page
  for (; old[b] && first(old[b]).parentNode !== parent; b++) e++; // it took itself away
  const left = old.slice(a, b), byKey = new Map<any, number>(), places: number[] = [];
  // From the end: the first row with a key gets it. A node of the app has none: what shows it is its key.
  for (let i = left.length; i--; ) byKey.set(left[i].k ?? left[i], i);
  const next = list.slice(a, e).map((v, i) => {
    const k = v.nodeType ? v[HOME] : v.values[template(v.strings, svg).key], at = k == null ? i : byKey.get(k)!, c = left[at];
    if (!c || !update(c, v)) return v.nodeType ? (v[HOME] = { n: [v], root: v }) : new Inst(v, svg);
    left[at] = 0;
    places[i] = at;
    return c;
  });
  // Take away what is left, also a dialog that moved itself to the <body>. A component can have a
  // remove() of its own. That runs, but not when only a key inside of a template is a new one.
  for (const c of left) if (c) nodes(c, (n) => (c.s?.parts ? n.replaceWith() : n.remove()));
  end[SHOWN] = [...old.slice(0, a), ...next, ...old.slice(b)];
  arrange(parent, places, next, old[b] ? first(old[b]) : end, first, nodes);
};

// A call from inside a drawing of the same root waits for it; the last one wins.
/** Shows `result` in `root`. The next call changes only what is different, so focus and typed text stay. */
export function render(root: ParentNode, result: HtmlResult): void;
export function render(root: any, result: any): void {
  if (!(result instanceof Result)) throw new TypeError("html`...` result required");
  let i = root[ROOT];
  // Rows that move or leave can run code that renders this container again. That waits for this one.
  if (root[BUSY]) return void (root[BUSY] = result);
  root[BUSY] = result;
  try {
    if (!(i?.n[0] && i.n.every((n: any) => n.parentNode === root || n.data) && update(i, result))) {
      root[ROOT] = null; // the new one can take a node of the app out of this one
      i = new Inst(result, inSvg(root), 1);
      // A setter may have asked for another template meanwhile: do not show this one first.
      if (root[BUSY].strings === result.strings) {
        root[ROOT] = i;
        root.replaceChildren(i.root);
      }
    }
  } finally {
    const next = root[BUSY];
    root[BUSY] = 0;
    if (next !== result) render(root, next);
  }
}

export { HOME, ROOT, SHOWN, flat, inSvg, text, template as getTemplate };
