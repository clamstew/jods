import { again, watch, stop, changed, settle, NODE, createStore, isPlain, type Watcher } from "../core/store/engine";
import { checkClass, checkDefaults, checkForms, checkResult } from "./hints";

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
  _a?: Record<string, string>; // _a: its attributes, see names()
};

const hop = Object.hasOwn; // hop: has own property

/** Text, numbers and booleans can be attributes. */
const prim = (def: unknown): boolean => /str|nu|boo/.test(typeof def);
/** The value of an attribute, of the same type as the first value of the prop. */
const coerce = (def: unknown, attr: string | null): unknown => {
  const number = typeof def == "number";
  return typeof def == "boolean" ? attr != null : attr == null || (number && (!attr.trim() || isNaN(attr as never))) ? def : number ? +attr : attr;
};

/**
 * The attributes of a class: `{ "max-items": "maxItems", maxitems: "maxItems" }`. The second is what HTML makes of
 * `maxItems="5"`. The first time, its props also get their getters and setters.
 */
const names = (ctor: PropsCtor): Record<string, string> => {
  if (hop(ctor, "_a")) return ctor._a!;
  const all: Record<string, string> = (ctor._a = {}), props = ctor.props, own = hop(ctor, "props");
  if (props) names(Object.getPrototypeOf(ctor)); // a class that is only there to be extended
  for (const key in props) {
    if (prim(props[key])) all[key.toLowerCase()] = all[key.replace(/[A-Z]/g, "-$&").toLowerCase()] = key;
    if (own && !hop(ctor.prototype, key)) Object.defineProperty(ctor.prototype, key, {
      get(this: JodsElement) {
        return key in this._pv ? this._pv[key] : props![key];
      },
      set(this: JodsElement, v: unknown) {
        if (Object.is((this as any)[key], v)) return;
        this._pv[key] = v;
        this.update();
      },
    });
  }
  if (process.env.NODE_ENV !== "production" && own) checkDefaults(props!);
  return all;
};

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
  declare _pv: PropsBag; // _pv: the props that got a value. The others have the first one
  declare _hd?: number; // _hd: hydrate dirty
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
  constructor() {
    super();
    this._pv = {};
  }
  static get observedAttributes(): string[] {
    return Object.keys(names(this as unknown as PropsCtor));
  }
  static set observedAttributes(v: string[]) {
    // v: assigned observed attribute names
    Object.defineProperty(this, "observedAttributes", {
      value: v,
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
      names(ctor); // linkedom does not read observedAttributes in define()
      const s0 = ctor.shadow; // s0: shadow at define time
      const k0 = ctor._a; // k0: _a at define time
      const p0 = ctor.props; // p0: props at define time
      const check = () => {
        try {
          const props = ctor.props;
          const a2k = ctor._a || k0; // a2k: attribute-to-key map
          const miss: string[] = []; // miss: props missing from _a
          if (props) {
            const late = props !== p0; // late: static props assigned after define
            for (const key in props) {
              if (
                late ||
                (prim(props[key]) && !Object.values(a2k || {}).includes(key))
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
    const ctor = this.constructor as unknown as PropsCtor, key = names(ctor)[name!];
    if (key) {
      const next = coerce(ctor.props![key], newVal!);
      if (Object.is((this as any)[key], next)) return;
      this._pv[key] = next;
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
      watch(0, () => this.ondisconnect?.()); // 0: read nothing for the parent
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
  connectedCallback(): void {
    if (this._s) return;
    const ctor = this.constructor as unknown as PropsCtor, all = names(ctor), pv = this._pv, el = this as any;
    // Most came with attributeChangedCallback() already. The others: a missing one, or a class with its own `observedAttributes`.
    for (const name in all) {
      const key = all[name];
      if (!(key in pv)) pv[key] = coerce(ctor.props![key], el.getAttribute(name) ?? el.getAttribute(key));
    }
    // Set before the class was there
    for (const key in ctor.props) if (hop(el, key)) {
      const v = el[key];
      delete el[key];
      el[key] = v;
    }
    if (
      process.env.NODE_ENV !== "production" &&
      this.shadowRoot &&
      !(this.constructor as any).shadow
    )
      console.warn(
        "[jods/element] render() is targeting Light DOM while the Declarative Shadow DOM root hides it. Add static shadow = true."
      );
    let first = !this._root;
    // Its own fields, such as `open = false`, go into one store: a write renders again when render() read it
    if (first) {
      const ks = Object.keys(el).filter((k) => k[0] != "_" && !/^stores?$/.test(k) && typeof el[k] != "function" && (typeof el[k] != "object" || !el[k] || isPlain(el[k]))); // ks: its own fields
      const own: any = createStore(Object.fromEntries(ks.map((k) => [k, el[k]]))); // own: those fields, as a store
      for (const k of ks)
        Object.defineProperty(el, k, { get: () => own[k], set: (v) => (own[k] = v), enumerable: true });
    }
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
      watch(0, () => this.build?.(this.root)); // 0: read nothing for the parent
    }
    const s: Connection = (this._s = {
      a: 1, on: 1, l: [], u: [],
      f: () => {
        s.r = 1;
        this.update();
        s.r = 0;
      },
    });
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
      watch(0, () => this.onconnect?.()); // 0: read nothing for the parent
      if (this._s === s && (this._hd || s.o || changed(s))) {
        s.o = 0;
        paint();
      }
    } else {
      watch(0, () => this.onconnect?.()); // 0: read nothing for the parent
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
        const r = this.root, fn = v?.[Symbol.for("jods.render")];
        if (f && (this.constructor as any).hydrate && !this._hd) {
          // What the server sent stays. `html` of jods/html/hydrate binds its handlers to it.
          if (v?.[Symbol.for("jods.hydrate")] && fn.call(v, r, 1) === false && process.env.NODE_ENV !== "production")
            console.warn(`[jods/element] <${this.localName}> static hydrate: the HTML did not match the template, so it was replaced.`);
        } else if (typeof fn == "function") fn.call(v, r);
        else if (v === null || v === false || v?.nodeType || Array.isArray(v))
          r.replaceChildren(...([v] as any[]).flat(1 / 0).filter((x) => x != null && typeof x != "boolean"));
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
