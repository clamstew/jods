import {
  withSubscriberBag,
  runWithSubscriberBag,
} from "../core/store/subscriber-bag";

/**
 * Optional Web Components helper (`jods/element`).
 *
 * build-once + subscribe/unsubscribe + microtask batching + optional shadow.
 * Imports subscriber-bag. `declare` fields only (no `#` / field initializers).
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
  declare _subs?: (() => void)[] | null;
  declare _queued?: boolean;
  declare _root?: ParentNode;
  declare _b?: boolean;
  declare _n?: number;
  declare _w?: () => void;

  build?(root: ParentNode): void;
  onconnect?(): void;
  ondisconnect?(): void;
  render?(): void;

  get root(): ParentNode {
    return this._root || this;
  }

  /** Schedule a coalesced re-render (no-op while detached). */
  update(): void {
    const slot = this._subs as any;
    if (!slot || slot.q) return;
    slot.q = 1;
    queueMicrotask(() => {
      const s = this._subs as any;
      if (!s || !s.q) return;
      s.q = 0;
      this._paint();
    });
  }

  attributeChangedCallback(): void {
    this.update();
  }

  connectedCallback(): void {
    if (this._subs) return;
    const first = !this._b;
    if (first) {
      this._b = 1 as any;
      const o = (this.constructor as { shadow?: ShadowOpt }).shadow;
      this._root = o
        ? this.shadowRoot || this.attachShadow(o === true ? { mode: "open" } : o)
        : this;
      this.build?.(this._root);
    }
    this.onconnect?.();
    const ss = this.stores || (this.store ? [this.store] : []);
    const slot = (this._subs = []) as any;
    slot.h = first;
    this._w = this.update;
    this.update = () => {};
    // Paint flags live on the subscription list: h holds the first connect
    // paint, w saves update() while connect stubs it, b is the subscriber bag,
    // p marks an in-progress paint, and d records a store write during it.
    slot.b = withSubscriberBag(() => {
      for (const s of ss) {
        const u = s.subscribe(() => {
          if (!slot.b) slot.h = 0;
          else if (slot.p) slot.d = 1;
          else {
            slot.h = 0;
            this.update();
          }
        });
        if (this._subs === slot) slot.push(u);
        else u();
      }
    });
    this._paint();
    slot.b.e?.();
  }

  disconnectedCallback(): void {
    for (const u of this._subs || []) u();
    this._subs = null;
    this._n = 0;
    this.ondisconnect?.();
  }

  /** try/catch + spin cap (8) so a throwing/looping render cannot brick the element. */
  _paint(): void {
    const slot = (this._subs || []) as any;
    // `-~undefined` is 1, so the first paint does not need `_n || 0`.
    if ((this._n = -~this._n!) > 8) {
      this._n = 0;
      if (process.env.NODE_ENV !== "production")
        console.warn("[jods/element] render spin cap");
      return;
    }
    const hold = slot.h;
    const run = () => {
      slot.h = slot.d = !(slot.p = 1);
      try {
        this.render?.();
      } catch (e) {
        console.error(e);
      }
      slot.p = 0;
    };
    runWithSubscriberBag(slot.b || [], run);
    this.update = this._w || this.update;
    if (slot.d && !hold) {
      slot.h = 1;
      this.update();
    } else if (!slot.q) this._n = 0;
  }
}

/** `customElements.define` that no-ops when already registered. */
export function define(name: string, ctor: CustomElementConstructor): void {
  if (!customElements.get(name)) customElements.define(name, ctor);
}
