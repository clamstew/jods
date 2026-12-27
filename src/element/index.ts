import { again, watch, stop, changed, storeOf, settle, NODE, type Watcher } from "../core/store/engine";
import { checkClass, checkForms, checkResult } from "./hints";

export { ancestor } from "./ancestor";

/** Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples. */

/** A store, or anything else with `subscribe()`. */
export type JodsStoreLike = {
  subscribe(fn: (...args: unknown[]) => void): () => void;
};

type PropsBag = Record<string, unknown>;

/** What a list that `render()` returns can have. */
export type JodsRenderChild =
  | Node
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly JodsRenderChild[];

/**
 * What `render()` can return: an `html` template, a node or a list, null for nothing.
 * Without a return the page stays as it is.
 */
export type JodsRenderResult =
  | void
  | null
  | false
  | Node
  | readonly JodsRenderChild[]
  | {
      readonly [key: symbol]: unknown;
    };

type PropsCtor = {
  props?: PropsBag;
  prototype: JodsElement;
  _a2k?: Record<string, string>; // _a2k: attribute-to-key map
};

const hop = Object.hasOwn; // hop: has own property

/** Put captured kids into Light DOM `<slot>` / `<slot name>` (dream Shape C). */
function slotFill(root: ParentNode, kids: Node[]): void {
  // root: paint root; kids: captured authored nodes
  const slots = (root as Element).querySelectorAll("slot");
  if (!slots[0]) return;
  const bag: Record<string, Node[]> = { "": [] }; // bag: nodes by slot name
  for (const n of kids) {
    const k = (n as Element).getAttribute?.("slot") || ""; // k: slot name
    (bag[k] || (bag[k] = [])).push(n);
  }
  for (const s of slots as any as HTMLSlotElement[]) {
    const a = bag[s.getAttribute("name") || ""]; // a: assigned nodes
    if (a?.[0]) s.replaceChildren(...a);
  }
}

function kebab(name: string): string {
  // kebab: camelCase to kebab-case
  return name.replace(/[A-Z]/g, "-$&").toLowerCase();
}

function prim(def: unknown): boolean {
  // prim: is primitive default
  const t = typeof def; // t: typeof default
  return t == "string" || t == "number" || t == "boolean";
}

function coerce(def: unknown, attr: string | null): unknown {
  // coerce: coerce attribute to prop type
  if (typeof def == "boolean") return attr != null;
  if (attr == null || (typeof def == "number" && attr.trim() == "")) return def;
  if (typeof def == "number") {
    const n = Number(attr); // n: numeric attribute
    return n != n ? def : n;
  }
  return attr;
}

function frz(v: unknown, seen: WeakSet<object>): void {
  // frz: deep-freeze plain default; seen: cycle set
  if (!v || typeof v != "object") return;
  if (typeof (v as any).subscribe == "function") return; // store proxy
  const arr = Array.isArray(v); // arr: is array default
  if (!arr) {
    const proto = Object.getPrototypeOf(v); // proto: default prototype
    if (proto !== Object.prototype && proto !== null) return;
  }
  if (seen.has(v as object)) return;
  seen.add(v as object);
  for (const k of Object.keys(v as object)) frz((v as any)[k], seen); // k: own key
  Object.freeze(v);
}

function ensureProps(ctor: PropsCtor): void {
  // ctor: element constructor
  if (!ctor || (ctor as unknown) === HTMLElement || hop(ctor, "_a2k"))
    return;
  ensureProps(Object.getPrototypeOf(ctor) as PropsCtor);
  const props = ctor.props;
  const a2k: Record<string, string> = (ctor._a2k = {}); // a2k: attribute-to-key map
  if (!props) return;
  const proto = ctor.prototype as any; // proto: subclass prototype
  const own = hop(ctor, "props"); // own: own static props
  for (const key in props) {
    if (prim(props[key])) a2k[kebab(key)] = key;
    if (!own || hop(proto, key)) continue;
    Object.defineProperty(proto, key, {
      get(this: JodsElement) {
        return ((this as any)._pv || props)[key]; // _pv: prop values
      },
      set(this: JodsElement, v: unknown) {
        // v: next prop value
        const el = this as any; // el: element as any
        const pv = (el._pv ||= { ...props }); // pv: prop values
        if (Object.is(pv[key], v)) return;
        pv[key] = v;
        (el._pa ||= {})[key] = 1; // _pa: props assigned in JS
        this.update();
      },
    });
  }
  if (process.env.NODE_ENV !== "production" && own) {
    const seen = new WeakSet<object>(); // seen: freeze cycle set
    for (const key in props) {
      const v = props[key]; // v: default value
      if (!v || typeof v != "object") continue;
      if (typeof (v as any).subscribe == "function") continue;
      const p = Object.getPrototypeOf(v); // p: default prototype
      if (!Array.isArray(v) && p !== Object.prototype && p !== null) continue;
      if (!Object.isFrozen(v))
        console.warn(
          '[jods/element] static props "' +
            key +
            '" is a shared mutable default. Replace it immutably (this.' +
            key +
            " = ...) or use a store() for mutable collections."
        );
      frz(v, seen);
    }
  }
}

function initProps(el: JodsElement): void {
  const anyEl = el as any; // anyEl: element as any
  const ctor = el.constructor as unknown as PropsCtor; // ctor: element constructor
  ensureProps(ctor);
  const props = ctor.props;
  if (!props) return;
  const pv = (anyEl._pv ||= { ...props }); // pv: prop values
  for (const key in props) {
    if (anyEl._pa?.[key] || !prim(props[key])) continue;
    pv[key] = coerce(
      props[key],
      el.getAttribute(kebab(key)) ?? el.getAttribute(key)
    );
  }
  for (const key in props) {
    if (!hop(el, key)) continue;
    const v = anyEl[key]; // v: pre-upgrade own value
    delete anyEl[key];
    anyEl[key] = v;
  }
}

/** One connection of an element to the page. */
interface Connection extends Watcher {
  u: (() => void)[]; // u: to unsubscribe from stores that are not of jods
  ac?: AbortController; // ac: behind `this.signal`
  o?: any; // o: draw, whatever it read
  r?: number; // r: update() is called only because of a write
  p?: number; // p: drawings one after the other, to stop a loop
  again?: number; // again: a store that is not of jods changed during the first drawing
}
/** Its `store` and `stores`. */
const storesOf = (el: JodsElementBase): any[] => [el.store, el.stores].flat();

const sheets = new Map<string, CSSStyleSheet>(); // sheets: one stylesheet for the same CSS text

function toSheet(css: string | CSSStyleSheet): CSSStyleSheet {
  if (typeof css != "string") return css;
  let sheet = sheets.get(css);
  if (!sheet) {
    sheets.set(css, (sheet = new CSSStyleSheet()));
    sheet.replaceSync?.(css); // jsdom has no replaceSync
  }
  return sheet;
}

// The sentence is there for the error message: a type error prints the type it wanted.
// Every `this` fits the rest, so nothing else is an error. Written out, without a name of
// its own: TypeScript copies it into the declarations of an exported mixin.
// Before the class: TypeScript reports the first member that differs.
// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging
interface JodsElementBase {
  /** Takes the element out of the page. jods calls it too. */
  remove(
    this:
      | "HTMLElement has a method remove(), and jods calls it. Use another name, such as removeItem()."
      // eslint-disable-next-line @typescript-eslint/no-empty-object-type
      | {}
      | null
      | undefined
      | void
  ): void;
}
// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging
class JodsElementBase extends HTMLElement {
  declare store?: JodsStoreLike;
  declare stores?: JodsStoreLike[];
  declare _root?: ParentNode; // _root: render root
  declare _pv?: PropsBag; // _pv: prop values
  declare _pa?: Record<string, number>; // _pa: props assigned in JS
  declare _hd?: number; // _hd: hydrate dirty
  declare _cnt?: Node[]; // _cnt: captured authored Light DOM children
  declare _s?: any; // _s: its Connection, while it is on the page
  declare _subs?: any; // _subs: the same, from the first drawing on
  declare _queued?: any; // _queued: for an update() of your own that waits, see the docs
  declare static hydrate?: boolean;
  /** `true`: an open shadow root. Without it the CSS of the page applies. */
  declare static shadow?: boolean | ShadowRootInit;
  /** CSS for the shadow root. */
  declare static styles?: string | CSSStyleSheet | (string | CSSStyleSheet)[];
  /** First values of the props. Text, numbers and booleans can be attributes too. */
  declare static props?: PropsBag;
  /** Runs once, before the first render. */
  build?(root: ShadowRoot | HTMLElement): void;
  /** In the page. Listeners with `{ signal: this.signal }` end by themselves. */
  onconnect?(): void;
  ondisconnect?(): void;
  /**
   * After each render, with the new elements in the page, for `showModal()` or `focus()`.
   * What it reads renders again too, as in `render()`, but not after an `await`.
   */
  onrender?(): void;
  /**
   * Runs again when a store value it read changed: once, after your handler. It gets the
   * element, so `render({ user }) {}` takes a prop out of it.
   */
  render?(el?: any): JodsRenderResult; // any: `el?: this` would refuse `render({ size }: UserCard)`
  static get observedAttributes(): string[] {
    const ctor = this as unknown as PropsCtor; // ctor: element constructor
    ensureProps(ctor);
    return Object.keys(ctor._a2k || {});
  }
  static set observedAttributes(v: string[]) {
    // v: assigned observed attribute names
    Object.defineProperty(this, "observedAttributes", {
      value: v,
      configurable: true,
      writable: true,
    });
  }
  static define<T extends typeof JodsElement>(this: T, tag: string): T {
    if (typeof customElements !== "undefined")
      define(tag, this as unknown as CustomElementConstructor);
    if (
      process.env.NODE_ENV !== "production" &&
      typeof customElements !== "undefined"
    ) {
      const ctor = this as unknown as PropsCtor & { shadow?: unknown }; // ctor: element constructor
      ensureProps(ctor); // linkedom does not read observedAttributes in define()
      const s0 = ctor.shadow; // s0: shadow at define time
      const k0 = ctor._a2k; // k0: _a2k at define time
      const p0 = ctor.props; // p0: props at define time
      const check = () => {
        try {
          const props = ctor.props;
          const a2k = ctor._a2k || k0; // a2k: attribute-to-key map
          const miss: string[] = []; // miss: props missing from _a2k
          if (props) {
            const late = props !== p0; // late: static props assigned after define
            for (const key in props) {
              if (
                late ||
                (prim(props[key]) && (!a2k || a2k[kebab(key)] != key))
              )
                miss.push(key);
            }
          }
          const lateS = ctor.shadow !== s0; // lateS: static shadow assigned after define
          if (!miss.length && !lateS) return;
          const what =
            (miss.length ? "static props (" + miss.join(", ") + ")" : "") +
            (miss.length && lateS ? " and " : "") +
            (lateS ? "static shadow" : ""); // what: late static fields
          console.warn(
            "[jods/element] <" +
              tag +
              "> ran define() before " +
              what +
              ' finished initializing. Call MyEl.define("' +
              tag +
              '") after the class body, or place static { this.define("' +
              tag +
              '"); } below static props and static shadow.'
          );
        } catch {
          // console.warn may be mocked; never throw from the microtask
        }
      };
      if (typeof queueMicrotask == "function") queueMicrotask(check);
    }
    return this;
  }
  get signal(): AbortSignal {
    if (this._s) return (this._s.ac ||= new AbortController()).signal;
    if (process.env.NODE_ENV !== "production")
      console.warn(
        "[jods/element] this.signal read while disconnected (or inside build()). Read it in onconnect() or an event handler so listeners survive reconnects."
      );
    return AbortSignal.abort();
  }
  attributeChangedCallback(
    name?: string,
    _oldVal?: string | null,
    newVal?: string | null
  ): void {
    if (name) {
      const ctor = this.constructor as unknown as PropsCtor; // ctor: element constructor
      ensureProps(ctor);
      const key = ctor._a2k?.[name];
      const props = ctor.props;
      if (key && props) {
        const pv = (this._pv ||= { ...props }); // pv: prop values
        const next = coerce(props[key], newVal ?? null);
        if (Object.is(pv[key], next)) return;
        pv[key] = next;
      }
    }
    if (this._s) this.update();
  }
  setAttribute(name: string, value: string): void {
    super.setAttribute(name, value);
    if (!this._s) this._hd = 1;
  }
  disconnectedCallback(): void {
    const s = this._s;
    this._end();
    try {
      this.ondisconnect?.();
    } finally {
      s?.ac?.abort();
    }
  }
  _end(): void {
    const s: Connection = this._s;
    this._s = this._subs = null;
    if (!s) return;
    stop(s);
    s.u.forEach((u) => u());
  }
  get root(): ShadowRoot | this {
    return (this._root || this) as ShadowRoot | this;
  }
  /** Authored Light DOM children, captured once before first paint (dream Shape B). */
  get content(): Node[] {
    return this._cnt || (this._cnt = []);
  }
  connectedCallback(): void {
    if (this._s) return;
    initProps(this);
    if (
      process.env.NODE_ENV !== "production" &&
      this.shadowRoot &&
      !(this.constructor as any).shadow
    )
      console.warn(
        "[jods/element] render() is targeting Light DOM while the Declarative Shadow DOM root hides it. Add static shadow = true."
      );
    let first = !this._root;
    let f: any; // f: first-connect static child
    if (first) {
      const o = (this.constructor as any).shadow; // o: shadow option
      this._root = o
        ? this.shadowRoot || this.attachShadow(o == 1 ? { mode: "open" } : o)
        : this;
      const css = (this.constructor as typeof JodsElement).styles; // css: static styles
      if (css) {
        if (o)
          try {
            (this._root as ShadowRoot).adoptedStyleSheets = ([css] as any[]).flat(9).map(toSheet);
          } catch (e) {
            console.error(e); // not a stylesheet, or one of another document: render without it
          }
        else if (process.env.NODE_ENV !== "production")
          console.warn(
            "[jods/element] static styles needs static shadow = true. Without a shadow root, use the page's CSS."
          );
      }
      if (process.env.NODE_ENV !== "production") checkForms(this);
      f = this.root.firstElementChild;
      this.build?.(this.root);
      // Light DOM: keep authored nodes across replaceChildren (skip hydrate adopt).
      if (
        !o &&
        !(f && (this.constructor as any).hydrate && !this._hd) &&
        this.firstChild &&
        !this._cnt
      )
        this._cnt = Array.from(this.childNodes);
    }
    const s: Connection = (this._s = {
      a: 1, on: 1, l: [], u: [],
      f: () => {
        s.r = 1;
        this.update();
        s.r = 0;
      },
    });
    // With `store` it hears of everything below the keys it reads, as in 4.6. Without, only of what it reads.
    s.deep = storesOf(this).map(storeOf);
    s.n = first; // n: what render() writes itself is no reason to draw again
    const paint = (f?: any) => this._paint(f);
    try {
      // jods' own stores are followed by reading them.
      for (const x of storesOf(this)) if (x && !x[NODE]) {
        const u = x.subscribe(() => (this._subs ? this.update() : (s.again = s.p)));
        if (this._s === s) s.u.push(u);
        else u();
      }
    } catch (e) {
      paint(f);
      if (this._s === s) this._end();
      throw e;
    }
    if (f && (this.constructor as any).hydrate && !this._hd) {
      paint(f);
      this.onconnect?.();
      if (this._s === s && (this._hd || s.o || changed(s))) {
        s.o = 0;
        paint();
      }
    } else {
      this.onconnect?.();
      if (this._s === s) paint(f);
    }
  }
  update(): void {
    const s: Connection = this._subs;
    if (!s) return void (this._hd = 1);
    s.o ||= !s.r; // o: draw, whatever it read
    if (s.t) return; // t: update scheduled
    s.t = 1;
    queueMicrotask(() => {
      if (!s.t) return;
      s.t = 0;
      if (this._s !== s) return;
      if (s.o || s.c || changed(s)) this._paint();
    });
  }
  _paint(f?: any): void {
    // f: first-connect static child
    const s: Connection = this._s || ({ l: [] } as any);
    if ((s.p = (s.p || 0) + 1) > 8) {
      if (process.env.NODE_ENV !== "production") console.warn("[jods/element] render spin cap");
      return void (s.p = 0);
    }
    s.o = 0;
    const old = s.l, mine = s.n, queued = this._queued;
    s.b = 1; // b: drawing
    s.n = 0;
    try {
      watch(s, () => {
        const v: any = this.render?.(this);
        // It read nothing: what it read before still counts, and every change of its stores.
        if (!s.l[0]) {
          again(old, s);
          storesOf(this).forEach((x) => x?.[NODE] && x.getState());
        }
        const r = this.root, fn = v?.[Symbol.for("jods.render")], ns: any[] = [];
        const add = (x: any): void => {
          if (x == null || typeof x == "boolean") return;
          if (Array.isArray(x)) x.forEach(add);
          else ns.push(x.nodeType ? x : x + "");
        };
        if (f && (this.constructor as any).hydrate && !this._hd) {
          // What the server sent stays. `html` of jods/html/hydrate binds its handlers to it.
          if (v?.[Symbol.for("jods.hydrate")] && fn.call(v, r, 1) === false && process.env.NODE_ENV !== "production")
            console.warn(`[jods/element] <${this.localName}> static hydrate: the HTML did not match the template, so it was replaced.`);
        } else if (typeof fn == "function") {
          fn.call(v, r);
          if (this._cnt) slotFill(r, this._cnt);
        } else if (v !== undefined && v !== true && (v === null || v === false || v.nodeType || Array.isArray(v))) {
          add(v);
          r.replaceChildren(...ns);
          if (this._cnt) slotFill(r, this._cnt);
        }
        s.b = 0;
        if (this._s === s) {
          this._subs = s;
          this.onrender?.();
        }
        if (process.env.NODE_ENV !== "production") checkResult(this, v);
      });
    } catch (e) {
      console.error(e);
    }
    s.b = 0;
    if (mine && s.own) settle(s, s.own);
    s.own = 0;
    if (this._s === s) this._subs = s;
    if (s.on && (s.again || changed(s))) {
      s.again = 0;
      s.n = 1;
      this.update();
    }
    if (!s.t && (queued || !this._queued)) s.p = 0;
  }
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface JodsElement extends JodsElementBase {}

type Statics = Pick<typeof JodsElementBase, keyof typeof JodsElementBase>;
export interface JodsElementConstructor extends Statics {
  new (): JodsElement;
  // The default is for JavaScript with checked types, which has no `<P>`.
  new <P extends object = JodsElement>(): JodsElement & P;
}

/**
 * Base class for a component:
 *
 * ```ts
 * class NoteCard extends JodsElement<typeof NoteCard.props> { // <...> types note.text and card.note
 *   static props = { note: null as Note | null };
 *   render({ note }: NoteCard) {
 *     return html`<p>${note?.text}</p>`; // from jods/html
 *   }
 * }
 * NoteCard.define("note-card"); // html`<note-card .note=${note}></note-card>`
 * ```
 *
 * It is an `HTMLElement`. Do not call a method `remove`, `focus` or `click`: write `removeNote()`,
 * not `remove()`. jods calls `remove()` when it takes the element out of the page.
 */
export const JodsElement = JodsElementBase as JodsElementConstructor;

/** The same as `ctor.define(name)`, for any element class. */
export function define(name: string, ctor: CustomElementConstructor): void {
  if (process.env.NODE_ENV !== "production") checkClass(name, ctor);
  if (!customElements.get(name)) customElements.define(name, ctor);
}
