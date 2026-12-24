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

const { map } = Array.prototype;
/** One parameter that is only the item: `row => ...`. Then the place in the list does not matter. */
const only = (fn) => /^\(?[^,=.()]*\)?\s*=>/.test(fn);
/**
 * `map()` of a store's list during render(). A function that is the same object as in the last drawing cannot
 * see variables of this drawing. Its rows remember what they read and are drawn alone, or kept.
 * An arrow function inside render() is a new one each time: map() as always.
 */
function mapRows(fn, self) {
  const s = cur, list = this, last = s?.last?.get(fn);
  if (!s?.m || self) return map.call([...list], fn, self);
  if (!s.rows.has(fn)) s.rows.set(fn, []);
  if (!last) return map.call([...list], (item, i) => fn(item, i, list));
  const now = s.rows.get(fn), any = only(fn);
  if (!last.by) {
    last.by = new Map();
    for (const row of last) last.by.has(row.k) ? last.by.get(row.k).push(row) : last.by.set(row.k, [row]);
  }
  return map.call([...list], (item, i) => {
    let row = last.by.get(item)?.find((row) => !row.n && (any || (row.i === i && row.list === list)));
    if (row) row.n = 1; // n: taken
    if (!row || s.all || row.e || changed(row)) {
      if (row) stop(row);
      row = { on: 1, a: 1, l: [], k: item, i, list, f: () => (s.late.add(row), s.f()), d: () => ((row.e = 1), (row.v = watch(row, () => fn(item, i, list))), (row.e = 0), row.v) }; // e: it threw
      now.push(row);
      try {
        return row.d();
      } catch {
        return fn(item, i, list); // it throws again, and now the element knows what it read
      }
    }
    now.push(row);
    return row.v;
  });
}
const hinted = new WeakSet();
const differ = (a, b) => {
  if (a?.strings) return a.strings !== b?.strings || a.values.some((v, i) => differ(v, b.values[i]));
  if (Array.isArray(a)) return !Array.isArray(b) || a.length !== b.length || a.some((v, i) => differ(v, b[i]));
  return typeof a !== typeof b || !(Object.is(a, b) || typeof a === "function" || (a && b && typeof a === "object"));
};
/** Development only: calls the row functions once more. A row that would look different now reads something that no store has. */
const checkRows = (el, s) => {
  for (const [fn, rows] of s.rows)
    for (const row of rows) {
      if (hinted.has(fn)) break;
      if (!row.on || row.e || changed(row)) continue;
      const w = { on: 1, a: 1, l: [], f() {} };
      try {
        if (!differ(row.v, watch(w, () => fn(row.k, row.i, row.list)))) continue;
        hinted.add(fn);
        console.warn(
          `[jods/element] <${el.localName}>: the row function ${fn.name || String(fn).slice(0, 60)} gives another result for the same data, so its rows can show old values. It uses something that is not in a store, such as a counter outside of the row. Put that into a store, or write the function inside render().`
        );
      } catch {
        /* the next drawing reports it */
      } finally {
        stop(w);
      }
    }
};
mapRows.list = class extends Array {};
mapRows.list.prototype.map = mapRows;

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
    if (s) stop(s), s.rows.forEach((rows) => rows.forEach(stop)), s.u.forEach((u) => u());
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
    const s = (this._s = { a: 1, on: 1, l: [], u: [], f: () => { s.r = 1; this.update(); s.r = 0; }, m: mapRows, late: new Set(), rows: new Map() }); // m, late, rows: see mapRows() // r: only because of a write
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
      if (this._s !== s) return;
      let all = s.o || changed(s) || this.onrender;
      for (const row of s.late)
        try {
          const old = row.v;
          all ||= row.on && changed(row) && !row.d()?._d?.(old);
        } catch {
          all = 1; // the full drawing reports the error, if it is still there
        }
      s.late.clear();
      if (all) this._paint();
      else if (process.env.NODE_ENV !== "production") checkRows(this, s);
    });
  }
  _paint(f?: any): void | number {
    // f: first-connect static child
    const s = this._s || { l: [] };
    if ((s.p = -~s.p) > 8) {
      if (process.env.NODE_ENV !== "production") console.warn("[jods/element] render spin cap");
      return (s.p = 0);
    }
    s.all = s.o; // update() was called: something changed that no row can know
    s.o = 0;
    const last = (s.last = s.rows || new Map());
    s.rows = new Map();
    s.m = mapRows;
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
        s.m = 0; // rows belong to render()
        if (this._s === s) (this._subs = s), this.onrender?.();
      });
    } catch (e) {
      console.error(e);
    }
    last.forEach((rows) => rows.forEach((row) => row.n ? (row.n = 0) : stop(row)));
    if (this._s === s) this._subs = s;
    if (process.env.NODE_ENV !== "production" && s.rows) checkRows(this, s);
    if (s.on && (s.again || changed(s))) (s.again = 0), this.update();
    if (!s.t) s.p = 0;
  }
}

export function define(name: string, ctor: CustomElementConstructor): void {
  if (!customElements.get(name)) customElements.define(name, ctor);
}
