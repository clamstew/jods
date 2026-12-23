/**
 * Templates, keyed lists and a component base for the moonshot core.
 *
 * `html` builds a DOM fragment once per template and afterwards only
 * touches the holes whose values changed. `each(list, row => html...)`
 * keeps one DOM row per object in the list, and gives every row its own
 * list of what it read, so after a write only the rows that read the
 * changed object run again.
 */
import { Scope, run, stale, raw, nodeFor, watch, group, claim } from "./core.ts";
import type { Node as StoreNode } from "./core.ts";

function fail(msg: string): never {
  throw new Error("[jods] " + msg);
}

export class Result {
  s: TemplateStringsArray;
  v: unknown[];
  constructor(s: TemplateStringsArray, v: unknown[]) {
    this.s = s;
    this.v = v;
  }
}

export function html(s: TemplateStringsArray, ...v: unknown[]): Result {
  return new Result(s, v);
}

class Each {
  list: any;
  fn: Function;
  constructor(list: any, fn: Function) {
    this.list = list;
    this.fn = fn;
  }
}

/**
 * A keyed list. Each object in `list` keeps its own DOM row when the list
 * is reordered, and a row runs again only when something it read changes.
 * No key is needed: the object is the key.
 */
export function each<T>(
  list: readonly T[] | null | undefined,
  fn: (item: T, index: number) => Result
): unknown {
  if (typeof list === "function")
    fail("each(list, row => html`...`): the arguments are swapped.");
  if (list != null && !Array.isArray(list))
    fail("each(list, fn): list must be an array.");
  if (typeof fn !== "function")
    fail("each(list, row => html`...`): the second argument must be a function.");
  return new Each(list || [], fn);
}

/* ------------------------------------------------------------------ */
/* Compile a template once                                             */
/* ------------------------------------------------------------------ */

const CHILD = 0, SOLE = 1, ATTR = 2, PROP = 3, BOOL = 4, EVENT = 5, MULTI = 6;

interface PartDef {
  kind: number;
  path: number[];
  i: number; // index of its first value
  name: string;
  strs?: string[]; // static pieces of a mixed attribute
}

interface Compiled {
  s: TemplateStringsArray;
  el: HTMLTemplateElement;
  parts: PartDef[];
  single: boolean; // one root element
  deep: boolean; // has child holes, so rows may hold nested lists
}

const cache = new WeakMap<TemplateStringsArray, Compiled>();
const MARK = /j\$(\d+)\$/;

function compile(s: TemplateStringsArray): Compiled {
  let h = "";
  let inTag = false;
  let quote = "";
  const names: Record<string, string> = {};
  for (let i = 0; i < s.length; i++) {
    const str = s[i];
    for (let j = 0; j < str.length; j++) {
      const ch = str[j];
      if (!inTag) {
        if (ch === "<" && /[a-zA-Z/]/.test(str[j + 1] || "")) inTag = true;
      } else if (quote) {
        if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === ">") inTag = false;
    }
    h += str;
    if (i === s.length - 1) break;
    if (inTag) {
      const m = /([^\s"'<>/=]+)\s*=\s*["']?[^"']*$/.exec(str);
      if (m) names[m[1].toLowerCase()] = m[1];
      else if (!quote)
        fail("html: a ${value} cannot be a tag or attribute name. Put it in an attribute value or between tags.");
      h += "j$" + i + "$";
    } else h += "<!--j$" + i + "$-->";
  }
  const el = document.createElement("template");
  el.innerHTML = h.trim().replace(/>\s*\n\s*</g, "><").replace(/>\s*\n\s*/g, ">").replace(/\s*\n\s*</g, "<");
  const parts: PartDef[] = [];
  let deep = false;
  const walk = (node: Node, path: number[]): void => {
    if (node.nodeType === 1) {
      const e = node as Element;
      for (const a of Array.from(e.attributes)) {
        if (!MARK.test(a.value)) continue;
        const pieces = a.value.split(MARK); // static, index, static, index, ...
        const orig = names[a.name] || a.name;
        const c = orig[0];
        const whole = pieces.length === 3 && !pieces[0] && !pieces[2];
        const kind = c === "@" ? EVENT : c === "." ? PROP : c === "?" ? BOOL : whole ? ATTR : MULTI;
        if (kind !== MULTI && kind !== ATTR && !whole)
          fail(`html: ${orig} takes one \${value} and nothing else.`);
        e.removeAttribute(a.name);
        parts.push({
          kind,
          path,
          i: +pieces[1],
          name: kind === ATTR || kind === MULTI ? a.name : orig.slice(1),
          strs: kind === MULTI ? pieces.filter((_, k) => k % 2 === 0) : undefined,
        });
      }
    } else if (node.nodeType === 8) {
      const m = MARK.exec((node as Comment).data);
      if (m) {
        deep = true;
        const parent = node.parentNode!;
        if (parent.childNodes.length === 1 && parent.nodeType === 1) {
          parent.removeChild(node);
          parts.push({ kind: SOLE, path: path.slice(0, -1), i: +m[1], name: "" });
        } else {
          (node as Comment).data = "";
          parts.push({ kind: CHILD, path, i: +m[1], name: "" });
        }
      }
      return;
    }
    const kids = Array.from(node.childNodes);
    for (let k = 0; k < kids.length; k++) walk(kids[k], path.concat(k));
  };
  walk(el.content, []);
  parts.sort((a, b) => a.i - b.i);
  const kids = el.content.childNodes;
  const c: Compiled = { s, el, parts, deep, single: kids.length === 1 && kids[0].nodeType === 1 };
  cache.set(s, c);
  return c;
}

/* ------------------------------------------------------------------ */
/* One live copy of a template                                         */
/* ------------------------------------------------------------------ */

class Inst {
  c: Compiled;
  a: Node; // first node
  b: Node; // last node
  st: any[]; // per part: its element, or a Child, or an event holder
  v: unknown[];
  constructor(c: Compiled, a: Node, b: Node, st: any[]) {
    this.c = c;
    this.a = a;
    this.b = b;
    this.st = st;
    this.v = [];
  }
}

function instantiate(r: Result): Inst {
  const c = cache.get(r.s) || compile(r.s);
  let root: Node, a: Node, b: Node;
  const skip = c.single ? 1 : 0;
  if (c.single) root = a = b = c.el.content.firstChild!.cloneNode(true);
  else {
    root = c.el.content.cloneNode(true);
    a = root.insertBefore(document.createTextNode(""), root.firstChild);
    b = root.lastChild!;
  }
  const parts = c.parts;
  const st = new Array(parts.length);
  for (let i = 0; i < parts.length; i++) {
    const path = parts[i].path;
    let n: Node = root;
    for (let j = skip; j < path.length; j++) {
      n = n.firstChild!;
      // +1 skips the start marker of a template with several roots
      for (let k = path[j] + (j === 0 ? 1 : 0); k > 0; k--) n = n.nextSibling!;
    }
    st[i] = n;
  }
  for (let i = 0; i < parts.length; i++) {
    const k = parts[i].kind;
    if (k === CHILD) st[i] = new Child(null, st[i]);
    else if (k === SOLE) st[i] = new Child(st[i], null);
  }
  const inst = new Inst(c, a, b, st);
  apply(inst, r.v);
  return inst;
}

class Handler {
  h: any = null;
  el: Element;
  constructor(el: Element) {
    this.el = el;
  }
  handleEvent(e: Event): void {
    const h = this.h;
    // One event is one batch: one repaint, one undo step, and if the
    // handler throws, its writes are taken back.
    if (h) group(() => h.call(this.el, e));
  }
}

function apply(inst: Inst, v: unknown[]): void {
  const parts = inst.c.parts;
  const old = inst.v;
  const st = inst.st;
  for (let p = 0; p < parts.length; p++) {
    const d = parts[p];
    const x: any = v[d.i];
    switch (d.kind) {
      case CHILD:
      case SOLE:
        if (x !== old[d.i] || (x !== null && typeof x === "object")) st[p].set(x);
        break;
      case ATTR:
        if (x !== old[d.i]) {
          if (x == null || x === false) st[p].removeAttribute(d.name);
          else if (d.name === "class") st[p].className = x;
          else st[p].setAttribute(d.name, x === true ? "" : x);
        }
        break;
      case PROP:
        if (st[p][d.name] !== x) st[p][d.name] = x;
        break;
      case BOOL:
        if (!x !== !old[d.i] || old.length === 0) st[p].toggleAttribute(d.name, !!x);
        break;
      case EVENT: {
        let h = st[p];
        if (!(h instanceof Handler)) {
          h = st[p] = new Handler(h);
          h.el.addEventListener(d.name, h);
        }
        if (x != null && x !== false && typeof x !== "function")
          fail(`html: @${d.name} needs a function, got ${typeof x}.`);
        h.h = x || null;
        break;
      }
      case MULTI: {
        const strs = d.strs!;
        let same = old.length > 0;
        let out = strs[0];
        for (let k = 1; k < strs.length; k++) {
          const y: any = v[d.i + k - 1];
          if (y !== old[d.i + k - 1]) same = false;
          out += (y == null || y === false ? "" : y) + strs[k];
        }
        if (!same) st[p].setAttribute(d.name, out);
      }
    }
  }
  inst.v = v;
}

function place(inst: Inst, parent: Node, ref: Node | null): void {
  if (inst.a === inst.b) parent.insertBefore(inst.a, ref);
  else {
    let n: Node | null = inst.a;
    while (n) {
      const next: Node | null = n === inst.b ? null : n.nextSibling;
      parent.insertBefore(n, ref);
      n = next;
    }
  }
}

/** True when a keyed list other than `self` may live inside removed rows. */
function nested(view: View | null, self: number): boolean {
  return view !== null && view.blocks.size > self;
}

function drop(inst: Inst): void {
  if (inst.c.deep) for (const s of inst.st) if (s instanceof Child) s.dispose();
  if (inst.a === inst.b) (inst.a as ChildNode).remove();
  else {
    let n: Node | null = inst.a;
    while (n) {
      const next: Node | null = n === inst.b ? null : n.nextSibling;
      (n as ChildNode).remove();
      n = next;
    }
  }
}

/* ------------------------------------------------------------------ */
/* A hole between tags                                                 */
/* ------------------------------------------------------------------ */

const EMPTY = 0, TEXT = 1, NODE = 2, INST = 3, BLOCK = 4;

class Child {
  p: Node | null; // set when this hole is its parent's only child
  e: Node | null; // otherwise: the comment that ends it
  k = EMPTY;
  x: any = null;
  constructor(p: Node | null, e: Node | null) {
    this.p = p;
    this.e = e;
  }
  get parent(): Node {
    return this.p || this.e!.parentNode!;
  }
  set(v: any): void {
    if (v == null || v === false || v === true) v = "";
    if (v instanceof Result) {
      if (this.k === INST && this.x.c.s === v.s) apply(this.x, v.v);
      else {
        this.clear();
        this.x = instantiate(v);
        place(this.x, this.parent, this.e);
        this.k = INST;
      }
    } else if (v instanceof Each || Array.isArray(v)) {
      if (this.k !== BLOCK) {
        this.clear();
        this.x = new Block(this);
        this.k = BLOCK;
      }
      this.x.update(v);
    } else if (typeof Node === "function" && v instanceof Node) {
      if (this.x === v) return;
      this.clear();
      this.parent.insertBefore(v, this.e);
      this.x = v;
      this.k = NODE;
    } else if (this.k === TEXT) this.x.data = v;
    else {
      this.clear();
      this.x = document.createTextNode(v);
      this.parent.insertBefore(this.x, this.e);
      this.k = TEXT;
    }
  }
  clear(): void {
    const k = this.k;
    if (k === INST) drop(this.x);
    else if (k === BLOCK) this.x.dispose(true);
    else if (k !== EMPTY) this.x.remove();
    this.k = EMPTY;
    this.x = null;
  }
  /** Forget nested lists; the DOM is being removed by the caller. */
  dispose(): void {
    if (this.k === INST) {
      if (this.x.c.deep) for (const s of this.x.st) if (s instanceof Child) s.dispose();
    } else if (this.k === BLOCK) this.x.dispose(false);
  }
}

/* ------------------------------------------------------------------ */
/* A list                                                              */
/* ------------------------------------------------------------------ */

class Row extends Scope {
  item: any;
  px: any; // what the row function is given
  inst!: Inst;
  i = 0;
  u = 0; // pass that last ran this row
  m = 0; // mark used while matching old rows to new items
  b: Block;
  constructor(item: any, px: any, b: Block) {
    super();
    this.item = item;
    this.px = px;
    this.b = b;
    this.own = this;
    this.ro = "render function";
  }
  /** Something this row read was written. */
  wake(): void {
    const b = this.b;
    if (b.dead || b.rows[this.i] !== this || !stale(this)) return;
    const prev = cur;
    cur = b.view;
    try {
      pass++;
      b.rerun(this);
    } finally {
      cur = prev;
    }
  }
}

let pass = 0;
let marks = 0;
let cur: View | null = null;
const TEXT_TPL = (x: unknown): Result => html`${x}`;

class Block {
  c: Child;
  rows: Row[] = [];
  fn: Function | null = null; // null: a plain array of values, by position
  list: any = null; // the proxy, to hand rows out
  items: any[] = []; // the plain array
  node: StoreNode | undefined;
  lv = -1;
  view: View | null = cur;
  dead = false;
  own = this;
  gone = false;

  constructor(c: Child) {
    this.c = c;
  }

  /** A fresh value arrived from the template: check everything. */
  update(v: Each | any[]): void {
    if (v instanceof Each) {
      if (!this.fn && this.view) this.view.blocks.add(this);
      this.fn = v.fn;
      this.list = v.list;
      this.items = raw(v.list);
      this.node = nodeFor(this.items);
      if (this.node) claim(this.node, this);
      const p = ++pass;
      this.reconcile();
      const rows = this.rows;
      for (let i = 0; i < rows.length; i++) if (rows[i].u !== p) this.rerun(rows[i]);
    } else {
      if (this.fn) fail("html: a hole switched between each() and an array.");
      const rows = this.rows;
      const n = v.length;
      const parent = this.c.parent;
      for (let i = 0; i < n; i++) {
        const x = v[i];
        const r = x instanceof Result ? x : TEXT_TPL(x);
        if (i < rows.length) this.put(rows[i], r);
        else {
          const row = new Row(x, x, this);
          row.inst = instantiate(r);
          place(row.inst, parent, this.c.e);
          rows.push(row);
        }
      }
      for (let i = rows.length - 1; i >= n; i--) drop(rows[i].inst);
      rows.length = n;
    }
  }

  /** Nothing new from the template: only look at what was written. */
  refresh(): void {
    if (this.dead || !this.fn) return;
    const p = ++pass;
    if (this.node === undefined || this.node.v !== this.lv) this.reconcile();
    const rows = this.rows;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.u !== p && stale(r)) this.rerun(r);
    }
  }

  /** The list itself was written. Rows that read anything else wake on their own. */
  wake(): void {
    if (this.dead || !this.node || this.node.v === this.lv) return;
    const prev = cur;
    cur = this.view;
    try {
      pass++;
      this.reconcile();
    } finally {
      cur = prev;
    }
  }

  make(item: any, i: number): Row {
    const px = item !== null && typeof item === "object" && this.node ? this.list[i] : item;
    const row = new Row(item, px, this);
    row.i = i;
    row.u = pass;
    const r = run(row, this.fn as any, px, i);
    if (!(r instanceof Result)) fail("each(list, fn): fn must return html`...`.");
    row.inst = instantiate(r);
    return row;
  }

  rerun(row: Row): void {
    row.u = pass;
    const r = run(row, this.fn as any, row.px, row.i);
    if (!(r instanceof Result)) fail("each(list, fn): fn must return html`...`.");
    this.put(row, r);
  }

  put(row: Row, r: Result): void {
    if (row.inst.c.s === r.s) apply(row.inst, r.v);
    else {
      const next = instantiate(r);
      place(next, row.inst.a.parentNode!, row.inst.a);
      drop(row.inst);
      row.inst = next;
    }
  }

  /** Make the DOM rows match `items`: same objects keep their rows. */
  reconcile(): void {
    const items = this.items;
    const old = this.rows;
    const n = items.length;
    const parent = this.c.parent;
    const end = this.c.e;
    if (this.node) this.lv = this.node.v;
    let next: Row[];
    if (old.length === 0) {
      next = new Array(n);
      if (n > 0) {
        const f = document.createDocumentFragment();
        for (let i = 0; i < n; i++) place((next[i] = this.make(items[i], i)).inst, f, null);
        parent.insertBefore(f, end);
      }
      this.rows = next;
      return;
    }
    if (n === 0) {
      this.wipe();
      return;
    }
    next = new Array(n);
    let os = 0, oe = old.length - 1, ns = 0, ne = n - 1;
    while (os <= oe && ns <= ne) {
      if (old[os].item === items[ns]) next[ns++] = old[os++];
      else if (old[oe].item === items[ne]) next[ne--] = old[oe--];
      else if (old[os].item === items[ne]) {
        place(old[os].inst, parent, old[oe].inst.b.nextSibling);
        next[ne--] = old[os++];
      } else if (old[oe].item === items[ns]) {
        place(old[oe].inst, parent, old[os].inst.a);
        next[ns++] = old[oe--];
      } else break;
    }
    if (os > oe) {
      if (ns <= ne) {
        const ref = ne + 1 < n ? next[ne + 1].inst.a : end;
        const f = document.createDocumentFragment();
        for (let i = ns; i <= ne; i++) place((next[i] = this.make(items[i], i)).inst, f, null);
        parent.insertBefore(f, ref);
      }
    } else if (ns > ne) {
      for (let i = os; i <= oe; i++) (old[i].gone = true), drop(old[i].inst);
    } else {
      const p = ++marks;
      const map = new Map<any, Row>();
      for (let i = os; i <= oe; i++) map.set(old[i].item, old[i]);
      for (let i = ns; i <= ne; i++) {
        const row = map.get(items[i]);
        if (row !== undefined && row.m !== p) {
          row.m = p;
          next[i] = row;
        }
      }
      for (let i = os; i <= oe; i++) if (old[i].m !== p) (old[i].gone = true), drop(old[i].inst);
      for (let i = ne; i >= ns; i--) {
        const ref = i + 1 < n ? next[i + 1].inst.a : end;
        let row = next[i];
        if (row === undefined) {
          row = next[i] = this.make(items[i], i);
          place(row.inst, parent, ref);
        } else if (row.inst.b.nextSibling !== ref) place(row.inst, parent, ref);
      }
    }
    const byIndex = (this.fn as Function).length > 1;
    for (let i = 0; i < n; i++) {
      const row = next[i];
      if (row.i !== i) {
        row.i = i;
        if (byIndex && row.u !== pass) this.rerun(row);
      }
    }
    this.rows = next;
  }

  wipe(): void {
    const rows = this.rows;
    if (rows.length === 0) return;
    for (const r of rows) r.gone = true;
    if (this.c.p && !nested(this.view, this.fn ? 1 : 0)) this.c.p.textContent = "";
    else for (const r of rows) drop(r.inst);
    this.rows = [];
  }

  dispose(dom: boolean): void {
    this.dead = this.gone = true;
    for (const r of this.rows) r.gone = true;
    if (this.view) this.view.blocks.delete(this);
    if (dom) this.wipe();
    else for (const r of this.rows) if (r.inst.c.deep) for (const s of r.inst.st) if (s instanceof Child) s.dispose();
  }
}

/* ------------------------------------------------------------------ */
/* Mounting                                                            */
/* ------------------------------------------------------------------ */

export class View {
  scope = new Scope();
  blocks = new Set<Block>();
  part: Child;
  fn: () => unknown;
  force = true;
  stop: (() => void) | null = null;

  constructor(target: Node, fn: () => unknown) {
    this.part = new Child(target, null);
    this.fn = fn;
    this.scope.ro = "render function";
    this.scope.own = this;
  }

  /** Something the outer render read was written. */
  wake(): void {
    if (this.stop && stale(this.scope)) this.refresh();
  }

  refresh(): void {
    const prev = cur;
    cur = this;
    try {
      if (this.force || stale(this.scope)) {
        this.force = false;
        this.part.set(run(this.scope, this.fn));
      } else for (const b of this.blocks) b.refresh();
    } finally {
      cur = prev;
    }
  }

  /** Repaint everything on the next microtask, for state jods cannot see. */
  update(): void {
    this.force = true;
    queueMicrotask(() => this.force && this.refresh());
  }

  start(): this {
    if (!this.stop) {
      this.stop = watch(this);
      this.force = true;
      this.refresh();
    }
    return this;
  }

  dispose(): void {
    if (this.stop) this.stop();
    this.stop = null;
  }
}

/** Render `fn()` into `target` now, and again when what it read changes. */
export function mount(target: Element | ShadowRoot | DocumentFragment, fn: () => unknown): View {
  if (typeof fn !== "function")
    fail("mount(target, () => html`...`): the second argument must be a function.");
  if (!target || typeof (target as any).appendChild !== "function")
    fail("mount(target, fn): target must be a DOM element.");
  (target as Element).textContent = "";
  return new View(target, fn).start();
}

/** Render once, with no tracking. 3.x name and argument order. */
export function render(target: Element, value: unknown): void {
  let part: Child = (target as any).$jods;
  if (!part) {
    target.textContent = "";
    part = (target as any).$jods = new Child(target, null);
  }
  part.set(value);
}

/* ------------------------------------------------------------------ */
/* Component base                                                      */
/* ------------------------------------------------------------------ */

const Base: typeof HTMLElement =
  typeof HTMLElement === "function" ? HTMLElement : (class {} as any);

export class JodsElement extends Base {
  /** `true` for an open shadow root. */
  static shadow?: boolean | ShadowRootInit;
  /** Defaults for properties. Strings, numbers and booleans also read attributes. */
  static props?: Record<string, unknown>;
  declare $v?: View;
  declare $p?: Record<string, unknown>;

  static define<T extends typeof JodsElement>(this: T, tag: string): T {
    customElements.define(tag, this as any);
    return this;
  }

  static get observedAttributes(): string[] {
    const props = this.props || {};
    const out: string[] = [];
    for (const key of Object.keys(props)) {
      const def = props[key];
      const prim = def === null || typeof def !== "object";
      const attr = key.replace(/[A-Z]/g, "-$&").toLowerCase();
      if (prim) out.push(attr);
      if (Object.prototype.hasOwnProperty.call(this.prototype, key)) continue;
      Object.defineProperty(this.prototype, key, {
        get(this: JodsElement) {
          const p = this.$p;
          if (p && key in p) return p[key];
          const a = prim ? this.getAttribute(attr) : null;
          if (typeof def === "boolean") return a !== null;
          if (a === null) return def;
          return typeof def === "number" ? (isNaN(+a) ? def : +a) : a;
        },
        set(this: JodsElement, v: unknown) {
          const p = this.$p || (this.$p = {});
          if (Object.is(p[key], v) && key in p) return;
          p[key] = v;
          this.update();
        },
      });
    }
    return out;
  }

  get root(): Element | ShadowRoot {
    const s = (this.constructor as typeof JodsElement).shadow;
    return s ? this.shadowRoot || this.attachShadow(s === true ? { mode: "open" } : s) : this;
  }

  connectedCallback(): void {
    if (this.$v) this.$v.start();
    else this.$v = mount(this.root, () => this.render());
    this.onconnect?.();
  }

  disconnectedCallback(): void {
    this.$v?.dispose();
    this.ondisconnect?.();
  }

  attributeChangedCallback(): void {
    this.update();
  }

  /** Ask for a repaint. Needed only for state that is not in a store or in `static props`. */
  update(): void {
    this.$v?.update();
  }

  onconnect?(): void;
  ondisconnect?(): void;
  render(): unknown {
    return fail(`${this.constructor.name} needs a render() method that returns html\`...\`.`);
  }
}

/** 3.x helper: define("x-tag", Class). */
export function define(tag: string, cls: CustomElementConstructor): void {
  if (typeof tag !== "string") fail('define("x-tag", Class): the arguments are swapped.');
  customElements.define(tag, cls);
}
