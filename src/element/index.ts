/**
 * Optional Web Components helper (`jods/element`).
 *
 * build-once + subscribe/unsubscribe + microtask batching + optional shadow.
 * Optional plain-object `static props` with typeof-based attribute coercion.
 * No core import. `declare` fields only (no `#` / field initializers).
 */

/** Minimal store shape: anything with `subscribe` that returns unsubscribe. */
export type JodsStoreLike = {
  subscribe(fn: (...args: unknown[]) => void): () => void;
};

type ShadowOpt = boolean | ShadowRootInit;

type PropsBag = Record<string, unknown>;

type PropsCtor = {
  props?: PropsBag;
  shadow?: ShadowOpt;
  _propsInit?: boolean;
  /** kebab-case attribute → prop key (primitives only). */
  _a2k?: Record<string, string>;
  prototype: JodsElement;
};

function kebab(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

function isObserved(def: unknown): boolean {
  const t = typeof def;
  return t === "string" || t === "number" || t === "boolean";
}

function coerce(def: unknown, attr: string | null): unknown {
  const t = typeof def;
  if (t === "boolean") return attr !== null;
  if (attr === null) return def;
  if (t === "number") {
    const n = Number(attr);
    return Number.isNaN(n) ? def : n;
  }
  // string (and any other observed type)
  return attr;
}

/** Install prototype accessors once per subclass that declares `static props`. */
function ensureProps(ctor: PropsCtor): void {
  if (Object.prototype.hasOwnProperty.call(ctor, "_propsInit")) return;
  Object.defineProperty(ctor, "_propsInit", { value: true });
  const props = ctor.props;
  const a2k: Record<string, string> = {};
  ctor._a2k = a2k;
  if (!props) return;
  const proto = ctor.prototype;
  for (const key of Object.keys(props)) {
    const def = props[key];
    if (isObserved(def)) a2k[kebab(key)] = key;
    Object.defineProperty(proto, key, {
      configurable: true,
      enumerable: true,
      get(this: JodsElement) {
        return (this._pv || props)[key];
      },
      set(this: JodsElement, v: unknown) {
        const pv = this._pv || (this._pv = Object.assign({}, props));
        if (Object.is(pv[key], v)) return;
        pv[key] = v;
        this.update();
      },
    });
  }
}

/** Defaults + pre-upgrade own-property rescue. */
function initProps(el: JodsElement, ctor: PropsCtor): void {
  ensureProps(ctor);
  const props = ctor.props;
  if (!props) return;
  if (!el._pv) el._pv = Object.assign({}, props);
  for (const key of Object.keys(props)) {
    if (Object.prototype.hasOwnProperty.call(el, key)) {
      const v = (el as unknown as PropsBag)[key];
      delete (el as unknown as PropsBag)[key];
      (el as unknown as PropsBag)[key] = v;
    }
  }
}

/**
 * Base class for custom elements backed by one or more jods stores.
 *
 * Subclasses set `store` / `stores`, optionally `static shadow` / `static props`,
 * implement `build(root)` (once) and `render()` (live store). Call `update()` from
 * property setters; observed attributes go through `attributeChangedCallback`.
 *
 * With `static props = { label: "", maxItems: 10, disabled: false, user: null }`,
 * primitive defaults become kebab-case observed attributes (typeof-based coercion);
 * object / null / undefined / function keys are JS-only reactive properties.
 */
export class JodsElement extends HTMLElement {
  declare store?: JodsStoreLike;
  declare stores?: JodsStoreLike[];
  declare _subs?: Array<() => void> | null;
  declare _queued?: boolean;
  declare _root?: ParentNode;
  declare _built?: boolean;
  declare _spins?: number;
  /** Per-instance prop values when `static props` is used. */
  declare _pv?: PropsBag;

  build?(root: ParentNode): void;
  onconnect?(): void;
  ondisconnect?(): void;
  render?(): void;

  /**
   * Auto-derived from `static props` primitive keys (kebab-case).
   * Subclasses may override with their own `static observedAttributes`.
   */
  static get observedAttributes(): string[] {
    const ctor = this as unknown as PropsCtor;
    ensureProps(ctor);
    return ctor._a2k ? Object.keys(ctor._a2k) : [];
  }

  get root(): ParentNode {
    return this._root || this;
  }

  /** Schedule a coalesced re-render (no-op while detached). */
  update(): void {
    if (this._queued || !this._subs) return;
    this._queued = true;
    queueMicrotask(() => {
      if (!this._queued) return;
      this._queued = false;
      this._paint();
    });
  }

  attributeChangedCallback(
    name: string,
    _oldVal: string | null,
    newVal: string | null
  ): void {
    const ctor = this.constructor as unknown as PropsCtor;
    ensureProps(ctor);
    const key = ctor._a2k?.[name];
    if (key && ctor.props) {
      const props = ctor.props;
      const pv = this._pv || (this._pv = Object.assign({}, props));
      pv[key] = coerce(props[key], newVal);
    }
    this.update();
  }

  connectedCallback(): void {
    if (this._subs) return;

    initProps(this, this.constructor as unknown as PropsCtor);

    if (!this._built) {
      this._built = true;
      const opt = (this.constructor as { shadow?: ShadowOpt }).shadow;
      this._root = opt
        ? this.shadowRoot ||
          this.attachShadow(opt === true ? { mode: "open" } : opt)
        : this;
      this.build?.(this._root);
    }

    this.onconnect?.();

    const stores = this.stores || (this.store ? [this.store] : []);
    let first = true;
    this._subs = stores.map((s) =>
      s.subscribe(() => (first ? this._paint() : this.update()))
    );
    first = false;
    if (!stores.length) this._paint();
  }

  disconnectedCallback(): void {
    this._subs?.forEach((u) => u());
    this._subs = null;
    this._queued = false;
    this._spins = 0;
    this.ondisconnect?.();
  }

  /** try/catch + spin cap (8) so a throwing/looping render cannot brick the element. */
  _paint(): void {
    if ((this._spins = (this._spins || 0) + 1) > 8) {
      this._spins = 0;
      if (process.env.NODE_ENV !== "production") {
        console.warn("[jods/element] render spin cap");
      }
      return;
    }
    try {
      this.render?.();
    } catch (e) {
      console.error(e);
    }
    if (!this._queued) this._spins = 0;
  }
}

/** `customElements.define` that no-ops when already registered. */
export function define(name: string, ctor: CustomElementConstructor): void {
  if (!customElements.get(name)) customElements.define(name, ctor);
}
