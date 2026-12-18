/** Optional Web Components helper (`jods/element`). */
import {
  withSubscriberBag,
  runWithSubscriberBag,
} from "../core/store/subscriber-bag";

export type JodsStoreLike = {
  subscribe(fn: (...args: unknown[]) => void): () => void;
};

type ShadowOpt = boolean | ShadowRootInit;

/** Custom element backed by one or more jods stores. */
export class JodsElement extends HTMLElement {
  declare store?: JodsStoreLike;
  declare stores?: JodsStoreLike[];
  declare _subs?: Array<() => void> | null;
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
      const t = this._t;
      if (t?.length) runWithSubscriberBag(t, () => this._paint());
      else this._paint();
    });
  }

  attributeChangedCallback(): void {
    this.update();
  }

  connectedCallback(): void {
    if (this._subs) return;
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
    // Collect subscribe()s under bagCollecting; paint outside so plain
    // subscribe() inside render() is not hijacked.
    this._t = withSubscriberBag(() => {
      this._subs = stores.map((s) =>
        s.subscribe(() => {
          // Mid-render writes: schedule one follow-up paint after `_painting`.
          if (this._painting) {
            this._dirty = true;
            return;
          }
          this.update();
        })
      );
    });
    runWithSubscriberBag(this._t, () => this._paint());
  }

  disconnectedCallback(): void {
    this._subs?.forEach((u) => u());
    this._subs = null;
    this._t = null;
    this._queued = false;
    this._painting = false;
    this._dirty = false;
    this._spins = 0;
    this.ondisconnect?.();
  }

  /** @returns false when render threw (bag restores prior deps). */
  _paint(): boolean {
    if ((this._spins = (this._spins || 0) + 1) > 8) {
      this._spins = 0;
      this._dirty = false;
      if (process.env.NODE_ENV !== "production") {
        console.warn("[jods/element] render spin cap");
      }
      return true;
    }
    this._painting = true;
    this._dirty = false;
    let ok = true;
    try {
      this.render?.();
    } catch (e) {
      console.error(e);
      ok = false;
    } finally {
      this._painting = false;
    }
    if (this._dirty) {
      this._dirty = false;
      this.update();
    } else if (!this._queued) {
      this._spins = 0;
    }
    return ok;
  }
}

export function define(name: string, ctor: CustomElementConstructor): void {
  if (!customElements.get(name)) customElements.define(name, ctor);
}
