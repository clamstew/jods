import { again, watch, stop, changed, storeOf, settle, NODE, type Watcher } from "../core/store/engine";
import type { Rows } from "../html/row";
import { checkClass, checkForms, checkResult, checkRows } from "./hints";

/** Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples. */

/** A store, or anything else with `subscribe()`. */
export type JodsStoreLike = {
  subscribe(fn: (...args: unknown[]) => void): () => void;
};

type PropsBag = Record<string, unknown>;

/** Child values accepted in a `render()` node array. */
export type JodsRenderChild =
  | Node
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly JodsRenderChild[];

/**
 * Value `JodsElement.render()` may return.
 * `undefined` keeps an imperative paint. `null` / `false` clear children.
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
  x?: Rows; // x: rows that are drawn alone, see row() in jods/html
  e: any; // e: the element
  d?: number; // d: render() runs
  o?: any; // o: draw, whatever it read
  all?: any; // all: the same, for the drawing that runs
  r?: number; // r: update() is called only because of a write
  p?: number; // p: drawings one after the other, to stop a loop
  again?: number; // again: a store that is not of jods changed during the first drawing
}
/** One use of a template with functions in its holes: `${() => row.label}`. A change of what they read draws only that. */
interface Live extends Watcher {
  e: any; // e: the element
  i: any; // i: the Inst, see jods/html
  v?: any; // v: its values, with the functions
  d(alone?: any): void; // d: draws it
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

class JodsElementBase extends HTMLElement {
  declare store?: JodsStoreLike;
  declare stores?: JodsStoreLike[];
  declare _root?: ParentNode; // _root: render root
  declare _pv?: PropsBag; // _pv: prop values
  declare _pa?: Record<string, number>; // _pa: props assigned in JS
  declare _hd?: number; // _hd: hydrate dirty
  declare _s?: any; // _s: its Connection, while it is on the page
  declare _subs?: any; // _subs: the same, from the first drawing on
  declare _live?: Set<Live>; // _live: what is drawn alone. The outer ones come first: they may take an inner one away
  declare _queued?: any; // _queued: for an update() of your own that waits, see the docs
  declare static hydrate?: boolean;
  /** `true` for an open shadow root, or a `ShadowRootInit`. */
  declare static shadow?: boolean | ShadowRootInit;
  /**
   * Styles for the shadow root: CSS text, a stylesheet, or a list of them.
   * Needs `static shadow`.
   */
  declare static styles?: string | CSSStyleSheet | (string | CSSStyleSheet)[];
  /** Plain-object defaults. Primitive keys become observed attributes. */
  declare static props?: PropsBag;
  /**
   * One-time DOM setup on first connect.
   * `root` is the shadow root when `static shadow` is set, otherwise the host.
   * Existing overrides may still type `root` as `ParentNode`, `HTMLElement`,
   * or `ShadowRoot`.
   */
  build?(root: ShadowRoot | HTMLElement): void;
  onconnect?(): void;
  ondisconnect?(): void;
  /**
   * Runs after each render, the first one too, when the new elements are in
   * the page. Use it for `showModal()`, `focus()`, or to measure something.
   * A store value it reads renders the element again, as in `render()`.
   * Not for `async`: what comes after an `await` is not tracked or caught.
   */
  onrender?(): void;
  /**
   * Patch the live DOM, or return a value `_paint()` mounts into `this.root`.
   *
   * It gets the element itself, so you can take props out of it:
   * `render({ user, size }) { ... }`.
   *
   * - `undefined` / omitted: leave the DOM as this method left it
   * - `null` / `false`: clear `this.root` children
   * - `Node` / `Node[]` (mixed arrays may include string / number / skip values):
   *   `replaceChildren(...)`
   * - object with `Symbol.for("jods.render")`: existing `jods/html` protocol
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
    s.x?.stop();
    this._live?.forEach((w) => (stop(w), (w.l = [])));
    s.u.forEach((u) => u());
  }
  get root(): ShadowRoot | this {
    return (this._root || this) as ShadowRoot | this;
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
    }
    const s: Connection = (this._s = {
      a: 1, on: 1, l: [], u: [], e: this,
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
      // onrender() runs after every drawing, so with it no row is drawn alone.
      if (s.o || s.c || changed(s) || s.x?.draw(this.onrender) || this._drawLive(this.onrender)) this._paint();
      else if (process.env.NODE_ENV !== "production") checkRows(this, s.x);
    });
  }
  /** jods/html: draws `i`, which has functions in its holes, with the values `v`. */
  _hole(i: any, v: any): void {
    const s: Connection = this._s, w: Live = (i.w ||= {
      e: this, i, a: 1, l: [],
      f: () => {
        w.t = 1;
        this._s.f();
      },
      d(alone?: any) {
        w.on = w.t = 1; // t: what it writes itself is no reason to run again
        try {
          watch(w, () => i.set(w.v, alone));
        } catch (e) {
          console.error(e); // it stays as it was, the others are drawn
        }
        w.t = 0;
      },
    });
    // What only such a function reads is no reason to draw the element, also when it has `store`.
    if (s.deep![0]) {
      s.deep = [];
      s.l = s.l.filter((_: any, i: number, l: any[]) => !l[i - (i % 3)].in) as any;
    }
    (this._live ||= new Set()).add(w);
    w.v = v;
    w.d();
  }
  /** Draws those that changed. True: the element has to draw, because it has onrender(). */
  _drawLive(all?: any): any {
    for (const w of this._live || [])
      if (!w.i.a.isConnected) {
        this._live!.delete(w);
        stop(w);
      } else if (w.t || !w.on) {
        const is = !w.on || w.c || changed(w);
        if (is && all) return 1;
        w.t = 0;
        if (is) w.d(1);
      }
  }
  _paint(f?: any): void {
    // f: first-connect static child
    const s: Connection = this._s || ({ l: [] } as any);
    if ((s.p = (s.p || 0) + 1) > 8) {
      if (process.env.NODE_ENV !== "production") console.warn("[jods/element] render spin cap");
      return void (s.p = 0);
    }
    s.all = s.o; // update() was called: something changed that no row can know
    s.o = 0;
    s.x?.begin();
    const old = s.l, mine = s.n, queued = this._queued;
    s.d = s.b = 1; // d: in render(). b: drawing
    s.n = 0;
    try {
      watch(s, () => {
        const v: any = this.render?.(this);
        const none = !s.l[0];
        const fn = v?.[Symbol.for("jods.render")];
        if (!(f && (this.constructor as any).hydrate && !this._hd)) {
          const r = this.root, ns: any[] = [];
          const add = (x: any): void => {
            if (x == null || typeof x == "boolean") return;
            if (Array.isArray(x)) x.forEach(add);
            else ns.push(x.nodeType ? x : x + "");
          };
          if (typeof fn == "function") fn.call(v, r);
          else if (v !== undefined && v !== true && (v === null || v === false || v.nodeType || Array.isArray(v))) {
            add(v);
            r.replaceChildren(...ns);
          }
        } else if (typeof fn == "function") fn.call(v, document.createDocumentFragment()); // only to know what it reads
        // It read nothing: what it read before still counts, and every change of its stores.
        if (none && !this._live?.size) {
          again(old, s);
          storesOf(this).forEach((x) => x?.[NODE] && x.getState());
        }
        s.d = s.b = 0;
        if (this._s === s) {
          this._subs = s;
          this._drawLive(); // before onrender() looks at them
          this.onrender?.();
        }
        if (process.env.NODE_ENV !== "production") checkResult(this, v);
      });
    } catch (e) {
      console.error(e);
    }
    s.d = s.b = 0;
    s.x?.end();
    this._drawLive();
    if (mine && s.own) settle(s, s.own);
    s.own = 0;
    if (this._s === s) this._subs = s;
    if (process.env.NODE_ENV !== "production") checkRows(this, s.x);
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
 * Base class for a component. In TypeScript, `static props` can also type
 * `this.size`, `render()` and `element.size` from outside:
 *
 * ```ts
 * class UserCard extends JodsElement<typeof UserCard.props> {
 *   static props = { user: null as User | null, size: 40 };
 *   render({ user, size }: UserCard) { ... }
 * }
 * ```
 *
 * It is an `HTMLElement`, so do not call a method `remove`, `focus` or `click`. That is
 * not always a type error, and jods calls `remove()` when it takes the element out of the page:
 *
 * ```ts
 * removeUser() { ... } // not remove()
 * ```
 */
export const JodsElement = JodsElementBase as JodsElementConstructor;

export function define(name: string, ctor: CustomElementConstructor): void {
  if (process.env.NODE_ENV !== "production") checkClass(name, ctor);
  if (!customElements.get(name)) customElements.define(name, ctor);
}
