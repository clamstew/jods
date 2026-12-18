/**
 * Optional Web Components helper (`jods/element`).
 *
 * build-once + subscribe/unsubscribe + microtask batching + optional shadow.
 * No core import. `declare` fields only (no `#` / field initializers).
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
 * `build(root)` (once) and `render()` (live store). Call `update()` from
 * property setters; observed attributes go through `attributeChangedCallback`.
 */
export class JodsElement extends HTMLElement {
  declare store?: JodsStoreLike;
  declare stores?: JodsStoreLike[];
  declare _subs?: Array<() => void> | null;
  declare _queued?: boolean;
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
    // Paint inside subscribe so dependency re-tracking wraps `render()`.
    // Do not gate on a turn-local flag — later writes in the same turn must
    // still paint (same-write double-notify is deduped in subscribe `__gen`).
    // Use `store.batch` / `update()` for coalescing; multi-store connect
    // coalescing is #108.
    this._subs = stores.map((s) => s.subscribe(() => this._paint()));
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
