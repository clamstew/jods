import { watch, stop, due, G, type Watcher } from "../core/store/engine";
import { beginOwnPaint, checkDefaults, checkDefine, checkForms, checkLightSlots, checkResult, endOwnPaint } from "./hints";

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

/** The attributes of a class: `{ "first-name": "firstName" }`. The first time, its props also get their getters and setters. */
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
  ac?: AbortController; // ac: behind `this.signal`
}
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
  declare _root?: ParentNode; // _root: render root
  declare _pv: PropsBag; // _pv: the props that got a value. The others have the first one
  declare _s?: any; // _s: its Connection, while it is on the page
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
                (prim(props[key]) && (!a2k || Object.values(a2k).indexOf(key) < 0))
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
    oldVal?: string | null,
    newVal?: string | null
  ): void {
    const ctor = this.constructor as unknown as PropsCtor, key = names(ctor)[name!];
    if (!key) {
      if (oldVal !== newVal) this.update();
    } else if (!hop(this, key)) (this as any)[key] = coerce(ctor.props![key], newVal!); // hop: it was set before the class was there
  }
  disconnectedCallback(): void {
    const s: Connection = this._s;
    this._s = null;
    if (!s) return;
    stop(s);
    try {
      watch(0, () => this.ondisconnect?.()); // 0: read nothing for the parent
    } finally {
      s.ac?.abort();
    }
  }
  get root(): ShadowRoot | this {
    return (this._root || this) as ShadowRoot | this;
  }
  connectedCallback(): void {
    if (this._s) return;
    const ctor = this.constructor as unknown as PropsCtor, all = names(ctor), pv = this._pv, el = this as any;
    // Most came with attributeChangedCallback(). Not all: `observedAttributes` can be another list, and `userName="…"` is not `user-name`.
    for (const name in all) if (!(all[name] in pv)) pv[all[name]] = coerce(ctor.props![all[name]], el.getAttribute(name) ?? el.getAttribute(all[name]));
    // What was set before the class was there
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
    if (!this._root) {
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
      watch(0, () => this.build?.(this.root)); // 0: read nothing for the parent
    }
    const s: Connection = (this._s = { on: 1, l: [], f: () => (s.o || this.update === JodsElementBase.prototype.update ? this._paint() : this.update()) }); // an own update() can wait, for example for a frame
    if (process.env.NODE_ENV !== "production") s.late = this.update !== JodsElementBase.prototype.update;
    G.page.w.add(s);
    watch(0, () => this.onconnect?.()); // 0: read nothing for the parent
    if (this._s === s) this._paint();
  }
  update(): void {
    const s: Connection = this._s;
    if (!s) return;
    s.o = 1; // o: draw, whatever it read
    due();
  }
  _paint(): void {
    const s: Connection = this._s || ({ l: [] } as any);
    s.o = 0;
    if (process.env.NODE_ENV !== "production") beginOwnPaint(this);
    if (process.env.NODE_ENV !== "production") checkLightSlots(this);
    try {
      watch(s, () => {
        const v: any = this.render?.(this);
        const r = this.root, fn = v?.[Symbol.for("jods.render")];
        if (typeof fn == "function") fn.call(v, r);
        else if (v === null || v === false || v?.nodeType || Array.isArray(v))
          r.replaceChildren(...([v] as any[]).flat(1 / 0).filter((x) => x != null && typeof x != "boolean"));
        if (this._s === s) this.onrender?.();
        if (process.env.NODE_ENV !== "production") checkResult(this, v);
        if (process.env.NODE_ENV !== "production") checkLightSlots(this);
      });
    } catch (e) {
      console.error(e);
    }
    if (process.env.NODE_ENV !== "production") endOwnPaint(this);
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

/**
 * A component without a class, for what shows something:
 *
 * ```ts
 * define("my-app", () => html`<p>${s.count}</p>`);
 * define("note-card", { note: null as Note | null, size: 40 }, ({ note, size }) => html`<p>...</p>`);
 * ```
 *
 * The second one has props with their first values, as in `static props`. The function is its `render()`: it gets the element, and runs
 * again when something that it read changed. A store next to it is shared by all elements of this name: for one that belongs to a single
 * element, or for `onconnect()` and methods, write a class.
 */
export function define(name: string, render: (el: JodsElement) => JodsRenderResult): void;
export function define<P extends object>(name: string, props: P, render: (el: JodsElement & P) => JodsRenderResult): void;
/** The same as `ctor.define(name)`, for any element class. */
export function define(name: string, ctor: CustomElementConstructor): void;
export function define(name: string, ctor: any, render: any = ctor): void {
  if (typeof customElements == "undefined" || customElements.get(name)) return;
  if (process.env.NODE_ENV !== "production") checkDefine(name, ctor, render, JodsElementBase);
  if (!(ctor.prototype instanceof HTMLElement)) {
    const own: any = class extends JodsElementBase {};
    own.props = ctor; // a function has no keys, so no props
    own.prototype.render = render;
    ctor = own;
  }
  customElements.define(name, ctor);
}
