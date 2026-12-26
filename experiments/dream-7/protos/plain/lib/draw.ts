// Shows plain data. Nothing is tracked: the view runs again after each event of a template, and a few times
// a second besides. It compares its values with the last ones and writes only what differs.

declare const process: { env: { NODE_ENV?: string } };
export const dev = process.env.NODE_ENV !== "production";

/** An event handler needs no types: `(e) => form.name = e.target.value`. */
export type HtmlValue =
  | ((event: Event & { [key: string]: any; target: any; currentTarget: any }) => unknown)
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  | {} | null | undefined | void;

// ---- When to look ----

/** Something to do at each look: draw a root, or save. */
export type Look = { run(): void; error?: string; /** In development: is the data as it was before the views ran? */ after?(): void };
/** A root is held weakly: an element that nobody uses any more takes its view along. */
export const looks = new Set<{ deref(): Look | undefined }>();
/** change: something is different, so the next look comes soon. typed: a person typed since the last look. events: how many so far. */
export const seen = { change: false, typed: null as object | null, events: 0 };
let busy = false, wait: number, timer: any, slow = 0;

const attempt = (one: Look): void => {
  try {
    one.run();
    one.error = "";
  } catch (error) {
    // The same error at each look is told once.
    if (one.error !== (one.error = String(error))) reportError(error);
  }
};
const next = (ms: number): void => {
  clearTimeout(timer);
  timer = setTimeout(look, ms);
};
/** Looks 16 ms from now, and then often for a second. */
export const soon = (): void => next((wait = 16));

/** Development only: says so when a view has changed what is kept. */
const afterViews = (): void => looks.forEach((ref) => ref.deref()?.after?.());

const look = (): void => {
  if (busy) return; // from inside a drawing: the next look comes soon
  busy = true;
  seen.change = false;
  const from = performance.now(), { events } = seen;
  for (const ref of looks) {
    const one = ref.deref();
    if (one) attempt(one);
    else looks.delete(ref);
  }
  // A blur during the drawing may change data, a view may not.
  if (dev && events === seen.events) afterViews();
  busy = false;
  seen.typed = null;
  // Soon after a change or an event, later and later when nothing happens. At most 5% of the time, and 1% when the page
  // rests, but at least twice a second, so a page that is slow to draw is never old for long.
  const took = performance.now() - from;
  wait = seen.change ? 16 : Math.min(wait * 1.1, 100);
  if (dev && !seen.change && took > 20 && !slow++) console.warn(`show: to look for changes takes ${Math.round(took)} ms. Put what takes long into memo()`);
  next(Math.min(Math.max(wait, took * (wait < 100 ? 20 : 100)), 500));
};

/** Draws what has changed right now. Only for code that needs the new page in its next line: it happens by itself otherwise. */
export function draw(): void {
  wait = 16;
  look();
}

const views = new WeakMap<Element, Look & { view: () => HtmlValue }>();
/** Shows what `view` returns in `root`, now and after each change of anything it reads. */
export function show(root: Element | string, view: () => HtmlValue): void {
  const el: any = typeof root === "string" ? document.querySelector(root) : root;
  if (dev && !el) throw new TypeError(`show: there is no element ${root}`);
  let own = views.get(el)!;
  if (!own) {
    const end = new Text();
    let items: Item[] = [], first = true;
    el.replaceChildren(end);
    views.set(el, (own = { view, run() {
      if (first || el.isConnected) items = fill(end, items, own.view());
      first = false;
    } }));
    looks.add(new WeakRef(own));
  }
  own.view = view;
  if (dev && !busy) for (const ref of looks) if (ref.deref()?.after) attempt(ref.deref()!);
  attempt(own);
  if (dev && !busy) afterViews();
  soon();
}

// ---- Templates ----

class Html {
  constructor(readonly strings: TemplateStringsArray, readonly values: readonly unknown[]) {}
}
class Bound {
  constructor(readonly data: any, readonly key: PropertyKey) {}
}
class Memo {
  result: unknown;
  constructor(readonly on: readonly unknown[], readonly view: () => HtmlValue) {}
}

/**
 * ```ts
 * html`<ul>${list.items.map((item) => html`<li key=${item.id}>${item.name}</li>`)}</ul>
 *   <input value=${bind(form, "name")}> <button disabled=${!form.name} @click=${save}>Save</button>`
 * ```
 */
export const html = (strings: TemplateStringsArray, ...values: HtmlValue[]): HtmlValue => new Html(strings, values);

/** A field that shows `data[key]` and writes back what is typed: `value=${bind(item, "name")}`, `checked=${bind(item, "done")}`. */
export function bind<T extends object>(data: T, key: keyof T): HtmlValue {
  if (dev && !(key in data)) throw new TypeError(`bind: there is no "${String(key)}" in the data`);
  return new Bound(data, key);
}

/** Draws a part only when one of the values in `on` is another one. For a part that takes long. */
export const memo = (on: readonly unknown[], view: () => HtmlValue): HtmlValue => new Memo(on, view);

type Part = {
  hole: number; // the number of its (first) value
  kind?: string; // none: content, "a" attribute, "?" on or off, "@" event, "." property
  name?: any;
  bits?: string[]; // the texts around the values of an attribute like class="a ${b}"
  path?: number[]; // the way down to its node, as child numbers
};
type Template = { root: Node; parts: Part[]; key: number };

const HOLE = "\uE000";
const templates = new WeakMap<TemplateStringsArray, Template[]>();

const parse = (strings: TemplateStringsArray, svg: boolean): Template => {
  /** The parts of each node that has some, in the order of the page. */
  const spots: Part[][] = [], t = document.createElement("template");
  let hole = 0, key = -1;
  const code = strings.join(HOLE).replace(/^\s*\n\s*|\s*\n\s*$/g, "").replace(/<!--[^]*?-->|<[a-z](?:"[^"]*"|'[^']*'|[^"'>])*>|\uE000/gi, (tag) => {
    const count = tag.split(HOLE).length - 1, parts: Part[] = [];
    if (!count) return tag;
    if (dev && tag === HOLE && /<\/?$/.test(strings[hole])) throw new TypeError(`html: a value cannot be the name of a tag: ${strings.join("${…}")}`);
    if (tag === HOLE) return spots.push([{ hole: hole++ }]), `<!--${HOLE}-->`;
    if (tag[1] === "!") return (hole += count), "";
    tag = tag.replace(/\s([^\s=>"']+)\s*=\s*("[^"]*"|'[^']*'|(?:(?!\/>)[^\s"'>])*)/g, (all, name: string, value: string) => {
      const bits = value.replace(/^["']|["']$/g, "").split(HOLE), whole = bits.length === 2 && !bits.join("");
      if (bits.length < 2 || name.includes(HOLE)) return all;
      if (name === "key" && !spots.length) key = hole;
      else {
        let kind = ".?@".includes(name[0]) ? name[0] : "a";
        if (kind !== "a") name = name.slice(1);
        else if (/^on/i.test(name)) (kind = "@"), (name = name.slice(2).toLowerCase());
        // What a field shows is a property. The attribute is only what it shows at first.
        if (/^(value|checked|selected)$/.test(name) && kind !== "@" && !/^<\w+-/.test(tag)) kind = ".";
        if (dev && !whole && kind !== "a") throw new TypeError(`html: ${name} takes one value: ${all}`);
        parts.push({ hole, kind, name, bits: whole ? undefined : bits });
      }
      hole += bits.length - 1;
      return "";
    });
    if (dev && tag.includes(HOLE)) throw new TypeError(`html: a value cannot stand here: ${tag.replaceAll(HOLE, "${…}")}`);
    spots.push(parts);
    return tag.replace(/\/?>$/, ` ${HOLE}$&`);
  });
  t.innerHTML = svg ? `<svg>${code}</svg>` : code;
  const root: any = svg ? t.content.firstChild : t.content, walk = document.createTreeWalker(root, 129), at: Node[] = [];
  for (let node: any = walk.nextNode(), next; node; node = next) {
    next = walk.nextNode();
    if (node.data === HOLE) at.push((node.replaceWith((node = new Text())), node));
    else if (node.nodeType === 1 && node.hasAttribute(HOLE)) at.push((node.removeAttribute(HOLE), node));
  }
  if (dev && at.length !== spots.length) throw new TypeError(`html: a value cannot stand inside a textarea, title, style or script: ${strings.join("${…}")}`);
  // What a hole shows stands in front of its text node, and the first node of a template has to stay.
  if (!root.firstChild || at.includes(root.firstChild)) root.prepend("");
  at.forEach((node: any, i) => {
    const path: number[] = [];
    for (; node !== root; node = node.parentNode) path.unshift([].indexOf.call(node.parentNode.childNodes, node as never));
    for (const part of spots[i]) part.path = path;
  });
  // Properties go last: the value of a <select> needs its options, and that of a slider its limits.
  return { root, key, parts: spots.flat().sort((a, b) => +(a.kind === ".") - +(b.kind === ".")) };
};

const template = (strings: TemplateStringsArray, svg: boolean): Template => {
  let both = templates.get(strings);
  if (!both) templates.set(strings, (both = []));
  return (both[+svg] ??= parse(strings, svg));
};
/** What makes a thing in a list the same as before: the key of a template, or the node itself. */
const keyOf = (value: any, svg: boolean): unknown =>
  value instanceof Html ? value.values[template(value.strings, svg).key] : value instanceof Node ? value : undefined;

/** One thing a hole shows: a template, a text, or a node of the app. Everything from `first` to `last` is its own. */
class Item {
  declare first: any;
  declare last: any;
  declare key: unknown;
  declare strings?: TemplateStringsArray;
  declare parts: Part[];
  declare nodes: any[];
  declare inside: Item[][];
  declare values: readonly unknown[];
  constructor(value: any, svg: boolean) {
    this.key = keyOf(value, svg);
    if (value instanceof Html) {
      const { root, parts } = template(value.strings, svg), box = document.importNode(root, true);
      this.first = box.firstChild;
      this.last = box.lastChild;
      this.strings = value.strings;
      this.parts = parts;
      this.nodes = parts.map((part) => {
        let node: any = box;
        for (let i of part.path!) for (node = node.firstChild; i--; ) node = node.nextSibling;
        return node;
      });
      this.inside = [];
      this.values = [];
      this.update(value);
    } else this.first = this.last = value instanceof Node ? value : new Text(text(value));
  }

  update(value: any): this {
    const { parts, nodes, values: old } = this, { values } = value;
    if (!this.strings) {
      if (!this.key) write(this.first, value);
      return this;
    }
    this.values = values;
    for (let i = 0; i < parts.length; i++) {
      const { kind, name, hole, bits } = parts[i], node = nodes[i], was = old[hole];
      let value: any = values[hole];
      if (!kind) {
        if (value !== was || typeof value === "object") this.inside[i] = fill(node, this.inside[i], value);
      } else if (kind === "@") {
        if (dev && value && typeof value !== "function") throw new TypeError(`html: @${name} takes a function, not ${value}`);
        if (value && !was) node.addEventListener(name, this);
      } else if (kind === ".") {
        if (value instanceof Bound) {
          if (!was) node.addEventListener("input", this);
          value = value.data[value.key];
        }
        setProperty(node, name, value, value !== was);
      } else if (bits ? bits.some((_, n) => n && values[hole + n - 1] !== old[hole + n - 1]) : value !== was) {
        if (bits) value = bits.reduce((all, bit, n) => all + text(values[hole + n - 1]) + bit);
        else if (kind === "?" || (typeof value === "boolean" && !name.startsWith("aria-"))) value = value ? "" : null;
        if (dev) text(value);
        if (value == null) node.removeAttribute(name);
        else node.setAttribute(name, value);
        seen.change = true;
      }
    }
    return this;
  }

  /** All events of a template come here. */
  handleEvent(event: Event): void {
    const el: any = event.currentTarget, { type } = event, { parts, nodes, values } = this;
    let done: any;
    if (dev) seen.events++;
    if (type === "submit" && !el.hasAttribute("action")) event.preventDefault();
    try {
      // Backwards: a bound field writes first, so a handler finds the new value.
      for (let i = parts.length; i--; ) {
        const { kind, name, hole } = parts[i], value: any = values[hole];
        if (nodes[i] !== el) continue;
        if (kind === "@" && name === type) done = value && value.call(el, event);
        else if (value instanceof Bound && type === "input") {
          const { data, key } = value;
          data[key] = typeof data[key] === "number" ? +el[name] || 0 : el[name];
        }
      }
    } finally {
      draw();
    }
    done?.finally?.(draw);
  }
}

const text = (value: unknown): string => {
  if (value == null || typeof value === "boolean") return "";
  if (dev && (typeof value === "object" || typeof value === "function")) throw new TypeError(`html: cannot show ${typeof value === "object" ? "an object: " + JSON.stringify(value) : "a function: call it"}`);
  return String(value);
};
const write = (node: Text, value: unknown): void => {
  const next = text(value);
  if (node.data !== next) (node.data = next), (seen.change = true);
};

const setProperty = (el: any, name: string, value: any, changed: boolean): void => {
  const isText = name === "value", next = isText ? text(value) : value;
  // A person can change these, so they are compared with what the field shows, not with the last value.
  if (el[name] === next || !(changed || /^(value|checked|selected|open)$/.test(name))) return;
  const focused = isText && el.matches(":focus"), { selectionStart: from, selectionEnd: to } = el;
  // "1." or nothing at all on the way to a number: leave it until the field is left
  if (focused && typeof value === "number" && +el.value === value) return;
  el[name] = next;
  seen.change = true;
  if (focused && from != null) el.setSelectionRange(from, to);
};

/** Each node of an item. `fn` may take it away. */
const each = ({ first, last }: Item, fn: (node: any) => void): void => {
  for (let node = first, next; ; node = next) {
    next = node.nextSibling;
    fn(node);
    if (node === last) break;
  }
};
/** Puts an item in front of `before`. */
const place = (item: Item, parent: any, before: Node | null): void => {
  const moves = item.first.parentNode === parent, focus: any = document.activeElement;
  each(item, (node) => parent[moves && parent.moveBefore ? "moveBefore" : "insertBefore"](node, before));
  if (moves && focus !== document.activeElement) focus.focus({ preventScroll: true }); // Safari has no moveBefore()
  seen.change = true;
};

/** Two results show the same. Functions are new each time, so they do not count. */
const alike = (a: any, b: any): boolean =>
  a === b || (typeof a === "function" && typeof b === "function") ||
  (a instanceof Html && b instanceof Html ? a.strings === b.strings && alike(a.values, b.values)
    : a instanceof Bound && b instanceof Bound ? a.data === b.data && a.key === b.key
    : Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((one, i) => alike(one, b[i])));

/** What there is to show, one by one. */
const flat = (value: any, out: unknown[]): unknown[] => {
  if (value == null || typeof value === "boolean") return out;
  if (typeof value === "object" && value[Symbol.iterator] && !(value instanceof Node)) for (const one of value) flat(one, out);
  else {
    if (dev && !(value instanceof Html || value instanceof Node)) text(value); // throws
    out.push(value);
  }
  return out;
};

const none: Item[] = [];
const memos = new WeakMap<Text, Memo>();
/** Shows `value` in front of `end`, where `old` is now. */
const fill = (end: Text, old: Item[] = none, value: unknown): Item[] => {
  if (value instanceof Memo) {
    const last = memos.get(end), { on, view } = value;
    if (last?.on.length === on.length && last.on.every((one, i) => Object.is(one, on[i]))) {
      if (dev && !alike(view(), last.result)) throw new Error("memo: the part has changed, but no value in its list has. Put what it shows into the list");
      return old;
    }
    memos.set(end, value);
    value = value.result = view();
  }
  // One text needs no node of its own: `end` shows it.
  const single = typeof value !== "object" || !value, list: any[] = single ? none : flat(value, []);
  write(end, single ? value : "");
  if (!list.length && !old.length) return none;

  const parent: any = end.parentNode, svg = parent.namespaceURI?.endsWith("svg") && parent.localName !== "foreignObject";
  const now: Item[] = [], from: (Item | undefined)[] = old.slice();
  const is = (item: Item, value: any): boolean => item.strings === value.strings && item.key === keyOf(value, svg);
  let a = 0, b = old.length - 1, c = 0, d = list.length - 1, places: Map<unknown, number> | undefined;
  while (a <= b && c <= d) {
    const start = from[a], stop = from[b];
    if (!start) a++;
    else if (!stop) b--;
    else if (is(start, list[c])) (now[c] = start.update(list[c++])), a++;
    else if (is(stop, list[d])) (now[d] = stop.update(list[d--])), b--;
    else if (is(start, list[d])) {
      place(start, parent, stop.last.nextSibling);
      (now[d] = start.update(list[d--])), a++;
    } else {
      places ??= new Map(old.map((item, i) => [item.key, i]));
      const value = list[c], at = places.get(keyOf(value, svg))!, found = from[at];
      if (found && is(found, value)) from[at] = undefined;
      place((now[c++] = found && is(found, value) ? found.update(value) : new Item(value, svg)), parent, start.first);
    }
  }
  const before = now[d + 1]?.first ?? end;
  while (c <= d) place((now[c] = new Item(list[c++], svg)), parent, before);
  for (; a <= b; a++) if (from[a]) each(from[a]!, (node) => node.remove()), (seen.change = true);
  return now;
};
