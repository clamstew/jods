// @ts-nocheck
import { watch, stop, changed, cur } from "../core/store/engine";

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

/** Rows of `w`, a drawing or a row itself, are thrown away. */
const drop = (w) => {
  for (const row of w.kids || []) drop(row), stop(row);
  w.kids = [];
};
/** `map` of a store's list during render(): each row remembers what it read, and can be drawn alone. */
function mapRows(fn, self) {
  const w = cur, out = [], group = { rows: [] }, list = this;
  if (!w?.m) return Array.prototype.map.call([...this], fn, self);
  out._g = group;
  Array.from(this).forEach((item, i) => {
    const row = { on: 1, a: 1, l: [], m: mapRows, top: w.top, f: () => (row.top.late.add(row), row.top.f()), make() {
      const v = watch(row, () => fn.call(self, item, i, list));
      if (v?.strings) v._r = group; // _r: read by jods/html
      return v;
    } };
    w.kids.push(row);
    // Draws the row again. False: its list did not go into the page as it is, or rows are not independent.
    row.r = () => {
      const above = group.rows[i - 1];
      if (!group.at || group.x || (above && !changed(above) && !alike(above.v, above.make()))) return;
      drop(row);
      row.v = row.make();
      return alike(row.v, row.make()) && group.at.row(i, (out[i] = row.v));
    };
    group.rows.push(row);
    drop(row);
    out[i] = row.v = row.make();
  });
  return out;
}
mapRows.list = class extends Array {};
mapRows.list.prototype.map = mapRows;
/** Would these two show the same? */
const alike = (a, b) =>
  Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((v, i) => alike(v, b[i]))
  : a?.strings ? a.strings === b?.strings && alike(a.values, b.values)
  : typeof a == "function" || a?.nodeType || Object.is(a, b);

export class JodsElement extends HTMLElement {
  declare store?: JodsStoreLike;
  declare stores?: JodsStoreLike[];
  declare _root?: ParentNode; // _root: render root
  declare _pv?: PropsBag; // _pv: prop values
  declare _pa?: Record<string, number>; // _pa: props assigned in JS
  declare _hd?: number; // _hd: hydrate dirty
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
  _end() {
    const s = this._s;
    this._s = this._subs = null;
    if (s) drop(s), stop(s), s.u.forEach((u) => u());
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
      f = this.root.firstElementChild;
      this.build?.(this.root);
    }
    // s: this connection. a: called at once after a write, l: what render() read, u: to unsubscribe, n: painted
    const s = (this._s = { a: 1, on: 1, l: [], u: [], f: () => { s.r = 1; this.update(); s.r = 0; } });
    s.top = s;
    s.late = new Set(); // late: rows to look at
    s.m = mapRows; // r: only because of a write
    const paint = (f?) => this._paint(f);
    try {
      // jods' own stores are followed by reading them.
      for (const x of [this.store, this.stores].flat()) if (x && !x[Symbol.for("jods.n")]) {
        const u = x.subscribe(() => (this._subs ? this.update() : (s.again = s.p)));
        this._s === s ? s.u.push(u) : u();
      }
    } catch (e) {
      paint(f);
      if (this._s === s) this._end();
      throw e;
    }
    if (f && this.constructor.hydrate && !this._hd) {
      paint(f);
      this.onconnect?.();
      if (this._s === s && (this._hd || s.o || changed(s))) (s.o = 0), paint();
    } else {
      this.onconnect?.();
      if (this._s === s) paint(f);
    }
  }
  update(): void {
    const s = this._subs; // from the first drawing on
    if (!s) return void (this._hd = 1);
    s.o ||= !s.r; // o: draw, whatever it read
    if (s.t) return; // t: update scheduled
    s.t = 1;
    queueMicrotask(() => {
      if (!s.t) return;
      s.t = 0;
      let all = s.o || changed(s);
      try {
        all ||= [...s.late].some((row) => row.on && changed(row) && !row.r());
      } catch {
        all = 1; // the full drawing reports the error, if it is still there
      }
      s.late.clear();
      if (this._s === s && all) this._paint();
    });
  }
  _paint(f?: any): void | number {
    // f: first-connect static child
    const s = this._s || { l: [] };
    if ((s.p = -~s.p) > 8) {
      if (process.env.NODE_ENV !== "production") console.warn("[jods/element] render spin cap");
      return (s.p = 0);
    }
    s.o = 0;
    drop(s);
    try {
      watch(s, () => {
        const v = this.render?.(this);
        // It reads nothing yet: every change of its stores counts.
        if (!s.l[0]) [this.store, this.stores].flat().forEach((x) => x?.[Symbol.for("jods.n")] && x.getState());
        if (!(f && this.constructor.hydrate && !this._hd)) {
          const r = this.root, fn = v?.[Symbol.for("jods.render")], ns = [];
          const add = (x) => {
            if (x == null || typeof x == "boolean") return;
            if (Array.isArray(x)) x.forEach(add);
            else ns.push(x.nodeType ? x : x + "");
          };
          if (typeof fn == "function") fn.call(v, r);
          else if (v !== undefined && v !== true && (v === null || v === false || v.nodeType || Array.isArray(v))) {
            if (process.env.NODE_ENV !== "production" && Array.isArray(v) && v.flat(9).some((x) => x?.[Symbol.for("jods.render")]))
              console.warn(
                "[jods/element] render() returned a list of html templates, which shows as [object Object]. Return html`${list}` instead."
              );
            add(v);
            r.replaceChildren(...ns);
          }
        }
      });
    } catch (e) {
      console.error(e);
    }
    if (this._s === s) this._subs = s;
    if (s.on && (s.again || changed(s))) (s.again = 0), this.update();
    if (!s.t) s.p = 0;
  }
}

export function define(name: string, ctor: CustomElementConstructor): void {
  if (!customElements.get(name)) customElements.define(name, ctor);
}
