/**
 * Optional Web Components helper (`jods/element`).
 *
 * build-once + subscribe on connect + unsubscribe on disconnect + microtask
 * batching. Optional shadow via subclass `static shadow`. No core import.
 *
 * `declare` fields only — no class-field initializers / `#` privates / static
 * field initializers — so the entry stays ≤ 0.5 kB gzip.
 */

/** Minimal store shape: anything with `subscribe` that returns unsubscribe. */
export type JodsStoreLike = {
  subscribe(fn: (...args: unknown[]) => void): () => void;
};

type ShadowOpt = boolean | ShadowRootInit;

/**
 * Base class for custom elements backed by one or more jods stores.
 *
 * Subclasses set `store` / `stores`, optionally `static shadow`, implement
 * `build(root)` (once) and `render()` (reads the **live** store). Prefer
 * `onconnect` / `ondisconnect` for outside resources.
 *
 * Set `static shadow = true` (open) or a `ShadowRootInit` on the subclass —
 * not declared as a field here (avoids esbuild helper bloat).
 */
export class JodsElement extends HTMLElement {
  declare store?: JodsStoreLike;
  declare stores?: JodsStoreLike[];
  declare _subs?: Array<() => void> | null;
  declare _queued?: boolean;
  declare _root?: ParentNode;
  declare _built?: boolean;

  build?(root: ParentNode): void;
  onconnect?(): void;
  ondisconnect?(): void;
  render?(): void;

  /** Shadow root when shadowed, otherwise the host. */
  get root(): ParentNode {
    return this._root || this;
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
    let first = true;
    this._subs = stores.map((s) =>
      s.subscribe(() => (first ? this.render?.() : this._schedule()))
    );
    first = false;
    if (!stores.length) this.render?.();
  }

  disconnectedCallback(): void {
    this._subs?.forEach((u) => u());
    this._subs = null;
    this._queued = false;
    this.ondisconnect?.();
  }

  _schedule(): void {
    if (this._queued || !this._subs) return;
    this._queued = true;
    queueMicrotask(() => {
      if (!this._queued) return;
      this._queued = false;
      this.render?.();
    });
  }
}

/** `customElements.define` that no-ops when already registered. */
export function define(name: string, ctor: CustomElementConstructor): void {
  if (!customElements.get(name)) customElements.define(name, ctor);
}
