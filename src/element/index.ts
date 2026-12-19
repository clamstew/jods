import {
  withSubscriberBag,
  runWithSubscriberBag,
} from "../core/store/subscriber-bag";

export type JodsStoreLike = {
  subscribe(fn: (...args: unknown[]) => void): () => void;
};

type PropsBag = Record<string, unknown>;

type PropsCtor = {
  props?: PropsBag;
  prototype: JodsElement;
  _a2k?: Record<string, string>; // _a2k: attribute-to-key map
};

const hop = Object.prototype.hasOwnProperty;

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, "-$&").toLowerCase();
}

function prim(def: unknown): boolean {
  const t = typeof def;
  return t == "string" || t == "number" || t == "boolean";
}

function coerce(def: unknown, attr: string | null): unknown {
  if (typeof def == "boolean") return attr != null;
  if (attr == null || (typeof def == "number" && attr.trim() == "")) return def;
  if (typeof def == "number") {
    const n = Number(attr);
    return n != n ? def : n;
  }
  return attr;
}

function ensureProps(ctor: PropsCtor): void {
  if (!ctor || (ctor as unknown) === HTMLElement || hop.call(ctor, "_a2k"))
    return;
  ensureProps(Object.getPrototypeOf(ctor) as PropsCtor);
  const props = ctor.props;
  const a2k: Record<string, string> = (ctor._a2k = {});
  if (!props) return;
  const proto = ctor.prototype as any;
  const own = hop.call(ctor, "props");
  for (const key in props) {
    if (prim(props[key])) a2k[kebab(key)] = key;
    if (!own || hop.call(proto, key)) continue;
    Object.defineProperty(proto, key, {
      get(this: JodsElement) {
        return ((this as any)._pv || props)[key]; // _pv: prop values
      },
      set(this: JodsElement, v: unknown) {
        const el = this as any;
        const pv = el._pv || (el._pv = Object.assign({}, props));
        if (Object.is(pv[key], v)) return;
        pv[key] = v;
        (el._pa || (el._pa = {}))[key] = 1; // _pa: props assigned in JS
        this.update();
      },
    });
  }
}

function initProps(el: JodsElement): void {
  const anyEl = el as any;
  const ctor = el.constructor as unknown as PropsCtor;
  ensureProps(ctor);
  const props = ctor.props;
  if (!props) return;
  const pv = anyEl._pv || (anyEl._pv = Object.assign({}, props));
  for (const key in props) {
    if (anyEl._pa?.[key] || !prim(props[key])) continue;
    pv[key] = coerce(
      props[key],
      el.getAttribute(kebab(key)) ?? el.getAttribute(key)
    );
  }
  for (const key in props) {
    if (!hop.call(el, key)) continue;
    const v = anyEl[key];
    delete anyEl[key];
    anyEl[key] = v;
  }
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
  build?(root: ParentNode): void;
  onconnect?(): void;
  ondisconnect?(): void;
  render?(): unknown;
  static get observedAttributes(): string[] {
    const ctor = this as unknown as PropsCtor;
    ensureProps(ctor);
    return ctor._a2k ? Object.keys(ctor._a2k) : [];
  }
  _q(): void {
    // _q: teardown subscriptions
    for (const u of this._s || []) u();
    this._s = this._subs = null;
    this._n = 0;
  }
  attributeChangedCallback(
    name?: string,
    _oldVal?: string | null,
    newVal?: string | null
  ): void {
    if (name) {
      const ctor = this.constructor as unknown as PropsCtor;
      ensureProps(ctor);
      const key = ctor._a2k?.[name];
      const props = ctor.props;
      if (key && props) {
        const pv = this._pv || (this._pv = Object.assign({}, props));
        const next = coerce(props[key], newVal ?? null);
        if (Object.is(pv[key], next)) return;
        pv[key] = next;
      }
    }
    this.update();
  }
  disconnectedCallback(): void {
    this._q();
    this.ondisconnect?.();
  }
  get root(): ParentNode {
    return this._root || this;
  }
  connectedCallback(): void {
    if (this._s) return;
    initProps(this);
    let first = !this._root;
    if (first) {
      const o = (this.constructor as any).shadow;
      this._root = o
        ? this.shadowRoot || this.attachShadow(o == 1 ? { mode: "open" } : o)
        : this;
      this.build?.(this.root);
    }
    this.onconnect?.();
    const ss = this.stores || ([].concat as any)(this.store || []);
    const s = (this._s = []) as any;
    s.n = first;
    try {
      s.c = withSubscriberBag(() => {
        for (const x of ss) {
          const u = (x as any).subscribe(() => {
            if (!s.c) s.n = 0;
            else if (s.s) s.o = 1;
            else {
              s.n = 0;
              this.update();
            }
          }, { j: 1 });
          if (this._s === s) s.push(u);
          else u();
        }
      });
    } catch (e) {
      this._paint();
      this._q();
      throw e;
    }
    this._paint();
  }
  update(): void {
    const s = this._subs;
    if (!s || s.t) return;
    s.t = 1;
    queueMicrotask(() => {
      if (!s.t || this._subs !== s) return;
      s.t = 0;
      this._paint();
    });
  }
  _paint(): void | number {
    const s: any = this._s || [];
    if ((this._n = -~this._n!) > 8) {
      if (process.env.NODE_ENV !== "production")
        console.warn("[jods/element] render spin cap");
      return (this._n = 0);
    }
    const hold = s.n, q0 = this._queued;
    runWithSubscriberBag(s.c || [], () => {
      s.n = s.o = !(s.s = 1);
      try {
        const v: any = this.render?.();
        v?.[Symbol.for("jods.render")]?.bind?.(v)?.(this.root);
      } catch (e) {
        console.error(e);
      }
      s.s = 0;
    });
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
