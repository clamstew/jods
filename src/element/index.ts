import {
  withSubscriberBag,
  runWithSubscriberBag,
  getCurrentSubscriber,
  setCurrentSubscriber,
  reads,
  setReads,
  KEYS,
  painters,
  writes,
  rows,
} from "../core/store/subscriber-bag";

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
const rs: any[] = []; // rs: render subscriber stack

// A drawing: what it read, and the lists of rows it made. Each row is a drawing too.
type Drawing = { l: any[]; g: Rows[]; r?: (test?: number) => unknown; v?: unknown }; // v: what render() returned; l: reads; g: groups of rows; r: draw this row again
type Rows = { d: Drawing[]; p?: Set<(i: number) => void>; x?: number }; // d: rows; p: places in the page that show them; x: also used in another way
let now: Drawing | undefined; // now: running drawing

/** Runs `fn` and writes down on `to` what it reads. It subscribes to nothing. */
function track<T>(to: Drawing, fn: () => T): T {
  const before = [reads, getCurrentSubscriber(), now, rows.a] as const;
  setReads(to.l);
  setCurrentSubscriber((rows.a = null));
  now = to;
  try {
    return fn();
  } finally {
    setReads(before[0]);
    setCurrentSubscriber(before[1]);
    now = before[2];
    rows.a = before[3];
  }
}

/** `map` of a store's list during render(): each row remembers what it read. */
function mapRows(this: any[], fn: (item: any, i: number, list: any) => any, self?: any): any[] {
  const out: any[] = [];
  const group: Rows = ((out as any)._g = { d: [] }); // _g: rows, read by jods/html
  if (!now) return Array.prototype.map.call([...this], fn, self);
  now.g.push(group);
  const items = track(now, () => Array.from(this)); // what is in the list is read here, by the drawing around it
  items.forEach((item, i) => {
    const run = (to: Drawing) => ((to.l = []), (to.g = []), track(to, () => fn.call(self, item, i, this)));
    const row = {
      r(test) { // r: draw this row again, or with `test` only see if it makes the same
        if (test) return alike(row.v, run({} as Drawing));
        draw();
        group.p!.forEach((show) => show(i));
      },
    } as Drawing;
    const draw = () => {
      out[i] = row.v = run(row);
      if (row.v instanceof Object) (row.v as any)._g = group;
    };
    group.d.push(row); // first, so that an error does not lose what it read
    draw();
  });
  return out;
}
class List extends Array {}
List.prototype.map = mapRows as any;

function changed(l: any[]): boolean {
  try {
    for (let i = 0; i < l.length; i += 3) {
      const o = l[i], k = l[i + 1];
      if ((k === KEYS ? String(Object.keys(o)) : o[k]) !== l[i + 2]) return true;
    }
  } catch {
    return true;
  }
  return false;
}
// The element's own fields. Nothing says when an object in one of them changes from
// inside, so then there are none, and rows never draw alone.
function fields(el: any): unknown[] | undefined {
  const out: unknown[] = [];
  for (const k in el) {
    if (!hop(el, k)) break;
    const v = el[k];
    if (k[0] === "_") continue;
    if (v && typeof v == "object" && !v.nodeType && typeof v.subscribe != "function" && !v.__isProxy) return;
    out.push(v);
  }
  return out;
}
// Do two results of render() show the same? Handlers are new each time.
function alike(a: any, b: any): boolean {
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => alike(v, b[i]));
  if (a?.strings) return a.strings === b?.strings && alike(a.values, b.values);
  return typeof a == "function" || a?.nodeType || Object.is(a, b);
}
// Rows that did not go into the page as they are count as read by what is around them.
const stale = (d: Drawing): boolean => changed(d.l) || d.g.some((g) => (!g.p || g.x) && g.d.some(stale));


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

export class JodsElement extends HTMLElement {
  declare store?: JodsStoreLike;
  declare stores?: JodsStoreLike[];
  declare _subs?: any; // _subs: committed subscriber bag
  declare _s?: any; // _s: connect subscriber bag
  declare _queued?: any; // _queued: subclass scheduler flag
  declare _root?: ParentNode; // _root: render root
  declare _n?: number; // _n: paint spin count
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
  _q(): any {
    // _q: teardown subscriptions; returns the connect AbortController
    const bag = this._s as any, a = bag?.a; // bag: subscriber bag; a: auto-tracker
    for (const set of a?._fx || []) set.delete(a); // _fx: foreign subscription sets
    for (const u of bag || []) u();
    painters.delete(bag?.k); // k: check after a write
    this._s = this._subs = null;
    this._n = 0;
    return bag?.ac; // ac: connect AbortController
  }
  get signal(): AbortSignal {
    // signal: connect-scoped AbortSignal; ac: connect AbortController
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
    const ac = this._q(); // ac: connect AbortController
    try {
      this.ondisconnect?.();
    } finally {
      ac?.abort();
    }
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
    const ss = this.stores || ([].concat as any)(this.store || []); // ss: stores
    const s = (this._s = []) as any; // s: subscriber bag
    s.n = first; // n: paint pending
    s.u = () => { // u: on store notify
      if (!s.c) s.n = 0;
      else if (s.s) s.o = 1; // s: painting; o: paint again
      else {
        s.n = 0;
        this.update();
      }
    };
    try {
      s.c = withSubscriberBag(() => { // c: subscriber callbacks
        for (const x of ss) {
          const u = (x as any).subscribe(s.u, { j: 1 }); // u: unsubscribe; x: store; j: jods subscriber marker
          if (this._s === s) s.push(u);
          else u();
        }
      });
    } catch (e) {
      this._paint(f);
      this._q()?.abort();
      throw e;
    }
    // Track before onconnect so auto-tracked store writes there can dirty the skip.
    const hyd = !!(f && (this.constructor as any).hydrate && !this._hd); // hyd: hydrate skip candidate
    if (hyd) {
      this._paint(f);
      this.onconnect?.();
      const bag = this._subs as any; // bag: committed subscriber bag
      if (this._hd || bag?.t) { // t: update scheduled
        if (bag) bag.t = 0;
        this._paint();
      }
    } else {
      this.onconnect?.();
      this._paint(f);
    }
  }
  update(): void {
    const s = this._subs;
    if (!s) {
      this._hd = 1;
      return;
    }
    if (s.t) return; // t: update scheduled
    s.t = 1;
    queueMicrotask(() => {
      if (!s.t || this._subs !== s) return;
      s.t = 0;
      this._paint();
    });
  }
  /** After a write: draw what is out of date, all of it or only some rows. */
  _check(s: any, d: Drawing): void {
    if (s.t || this._subs !== s) return;
    if (stale(d)) return void this._paint();
    const late: Drawing[] = []; // late: rows that are out of date
    const visit = (at: Drawing) =>
      at.g.forEach((g) => g.d.forEach((row, i) => (stale(row) ? late.push(row, g.d[i - 1]) : visit(row))));
    visit(d);
    if (!late[0]) return;
    // A plain field of the element has changed too, or could have: draw everything.
    const now = fields(this);
    if (!now || !s.v || now.some((v, i) => v !== s.v[i])) return void this._paint();
    const before = writes;
    try {
      for (let i = 0; i < late.length; i += 2) {
        const row = late[i], above = late[i + 1];
        // A row that changes something outside itself does not make the same twice.
        if (above && !stale(above) && !above.r!(1)) return void this._paint();
        row.r!();
        if (!row.r!(1)) return void this._paint();
      }
    } catch {
      return void this._paint(); // which reports the error, if it is still there
    }
    if (process.env.NODE_ENV !== "production" && !stale(d)) {
      // Draw it all once more, only to compare: a row may use what jods cannot see.
      const was = d.v, all = track({} as Drawing, () => this.render?.(this));
      if (!alike(was, all)) {
        console.warn(
          "[jods/element] <" + this.localName + "> a row in map() uses a variable that changes outside the store, or changes one itself (like `sum += row.n`). " +
            "Rows are drawn one at a time, so it shows an old value. Keep it in the store or in static props, or work it out before map()."
        );
        return void this._paint();
      }
    }
    if (writes === before) this._n = 0;
    else if ((this._n = -~this._n!) > 8) {
      if (process.env.NODE_ENV !== "production") console.warn("[jods/element] render spin cap");
      this._n = 0;
      painters.delete(s.k);
    }
  }
  _paint(f?: any): void | number {
    // f: first-connect static child
    const s: any = this._s || []; // s: subscriber bag
    if ((this._n = -~this._n!) > 8) {
      if (process.env.NODE_ENV !== "production")
        console.warn("[jods/element] render spin cap");
      return (this._n = 0);
    }
    const hold = s.n, q0 = this._queued, list = s.c || []; // hold: first-paint flag; q0: queued before paint; list: explicit trackingCallbacks
    let d: Drawing | undefined; // d: this drawing
    const paint = () => {
      s.n = s.o = !(s.s = 1); // n: paint pending; o: paint again; s: painting
      try {
        const v: any = this.render?.(this); // v: render result
        if (process.env.NODE_ENV !== "production" && d) d.v = v;
        if (!(f && (this.constructor as any).hydrate && !this._hd)) {
          const r: any = this.root, // r: render root
            fn = v?.[Symbol.for("jods.render")], // fn: html commit
            ns: any[] = []; // ns: mountable children
          const add = (x: any) => {
            // x: child; add: collect a Node or string child
            if (x == null || typeof x == "boolean") return;
            if (Array.isArray(x)) x.forEach(add);
            else ns.push(x.nodeType ? x : x + "");
          };
          if (typeof fn == "function") fn.call(v, r);
          else if (v === null || v === false) r.replaceChildren();
          else if (v?.nodeType) r.replaceChildren(v); // Node / DocumentFragment / Text
          else if (Array.isArray(v)) {
            if (
              process.env.NODE_ENV !== "production" &&
              v.flat(9).some((x: any) => x?.[Symbol.for("jods.render")])
            )
              console.warn(
                "[jods/element] render() returned a list of html templates, which shows as [object Object]. Return html`${list}` instead."
              );
            add(v);
            r.replaceChildren(...ns);
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        s.s = 0;
      }
    };
    // Auto-track jods reads when no explicit trackingCallbacks (empty runWithSubscriberBag would wipe _fx).
    let a = !list.length && this._s && (s.a || ((s.a = s.u)._j = 1, s.u)); // a: auto-tracker; _j: jods store tracker
    const before = writes;
    painters.delete(s.k);
    if (a) {
      d = { l: [], g: [] };
      for (const set of a._fx || []) set.delete(a); // _fx: foreign subscription sets
      a._fx = 0;
      rs.push(getCurrentSubscriber(), now, rows.map, rows.constructor, rows.a);
      setCurrentSubscriber((rows.a = a));
      rows.map = mapRows;
      rows.constructor = List;
      now = d;
    }
    try {
      if (list.length) runWithSubscriberBag(list, paint);
      else paint();
    } finally {
      if (a) {
        rows.a = rs.pop();
        rows.constructor = rs.pop();
        rows.map = rs.pop();
        now = rs.pop();
        setCurrentSubscriber(rs.pop());
      }
    }
    if (d?.g[0]) {
      // Rows do not subscribe: look at them after a write.
      s.v = fields(this); // v: plain fields
      if (writes !== before && stale(d)) s.o = 1;
      s.k = () => this._check(s, d);
      painters.add(s.k);
    }
    if (this._s === s) this._subs = s;
    if (s.o && !hold) {
      s.n = 1;
      this.update();
    } else if (!(s.t || (!q0 && this._queued))) this._n = 0;
  }
}

export function define(name: string, ctor: CustomElementConstructor): void {
  if (!customElements.get(name)) customElements.define(name, ctor);
}
