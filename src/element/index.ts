import {
  withSubscriberBag,
  runWithSubscriberBag,
} from "../core/store/subscriber-bag";

export type JodsStoreLike = {
  subscribe(fn: (...args: unknown[]) => void): () => void;
};

export class JodsElement extends HTMLElement {
  declare store?: JodsStoreLike;
  declare stores?: JodsStoreLike[];
  declare _subs?: (() => void)[] | null;
  declare _t?: (() => void)[] | null;
  declare _queued?: boolean;
  declare _painting?: boolean;
  declare _dirty?: boolean;
  declare _root?: ParentNode;
  declare _built?: boolean;
  declare _spins?: number;

  build?(root: ParentNode): void;
  onconnect?(): void;
  ondisconnect?(): void;
  render?(): void;

  get root(): ParentNode {
    return this._root || this;
  }

  update(): void {
    if (this._queued || !this._subs) return;
    this._queued = true;
    queueMicrotask(() => {
      if (!this._queued) return;
      this._queued = false;
      this._paint();
    });
  }

  attributeChangedCallback(): void {
    this.update();
  }

  connectedCallback(): void {
    if (this._subs) return;
    if (!this._built) {
      this._built = true;
      const o = (this.constructor as { shadow?: boolean | ShadowRootInit })
        .shadow;
      this._root = o
        ? this.shadowRoot || this.attachShadow(o === true ? { mode: "open" } : o)
        : this;
      this.build?.(this._root);
    }
    this.onconnect?.();
    const ss = this.stores || (this.store ? [this.store] : []);
    this._t = withSubscriberBag(() => {
      this._subs = ss.map((s) =>
        s.subscribe(() => {
          if (this._painting) this._dirty = true;
          else this.update();
        })
      );
    });
    if (!ss.length) this._subs = [];
    this._paint();
  }

  disconnectedCallback(): void {
    this._subs?.forEach((u) => u());
    this._subs = this._t = null;
    this._queued = this._painting = this._dirty = false;
    this._spins = 0;
    this.ondisconnect?.();
  }

  _paint(): boolean {
    if ((this._spins = (this._spins || 0) + 1) > 8) {
      this._spins = 0;
      this._dirty = false;
      if (process.env.NODE_ENV !== "production")
        console.warn("[jods/element] render spin cap");
      return true;
    }
    const run = () => {
      this._painting = true;
      this._dirty = false;
      let ok = true;
      try {
        this.render?.();
      } catch (e) {
        console.error(e);
        ok = false;
      }
      this._painting = false;
      if (this._dirty) {
        this._dirty = false;
        this.update();
      } else if (!this._queued) this._spins = 0;
      return ok;
    };
    const t = this._t;
    if (!t?.length) return run();
    let ok = true;
    runWithSubscriberBag(t, () => {
      ok = run();
    });
    return ok;
  }
}

export function define(n: string, c: CustomElementConstructor) {
  if (!customElements.get(n)) customElements.define(n, c);
}
