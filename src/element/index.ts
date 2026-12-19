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
  declare _slot?: (() => void)[] | null;
  declare _queued?: boolean;
  declare _root?: ParentNode;
  declare _b?: boolean;
  declare _n?: number;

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
      if (!slot.q || this._subs !== slot) return;
      slot.q = 0;
      this._paint();
    });
  }

  attributeChangedCallback(): void {
    this.update();
  }

  connectedCallback(): void {
    if (this._slot) return;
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
    const slot = (this._slot = []) as any;
    slot.h = first;
    try {
      slot.b = withSubscriberBag(() => {
        for (const s of ss) {
          const u = (s as any).subscribe(() => {
            if (!slot.b) slot.h = 0;
            else if (slot.p) slot.d = 1;
            else {
              slot.h = 0;
              this.update();
            }
          }, { j: 1 });
          if (this._slot === slot) slot.push(u);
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

  _q(): void {
    for (const u of this._slot || []) u();
    this._slot = this._subs = null;
    this._n = 0;
  }

  disconnectedCallback(): void {
    this._q();
    this.ondisconnect?.();
  }

  /** try/catch + spin cap (8) so a throwing/looping render cannot brick the element. */
  _paint(): void {
    const slot = (this._slot || []) as any;
    // `-~undefined` is 1, so the first paint does not need `_n || 0`.
    if ((this._n = -~this._n!) > 8) {
      this._n = 0;
      if (process.env.NODE_ENV !== "production")
        console.warn("[jods/element] render spin cap");
      return;
    }
    const hold = slot.h;
    const q0 = this._queued;
    runWithSubscriberBag(slot.b || [], () => {
      slot.h = slot.d = !(slot.p = 1);
      try {
        this.render?.();
      } catch (e) {
        console.error(e);
      }
      slot.p = 0;
    });
    if (this._slot === slot) this._subs = slot;
    if (slot.d && !hold) {
      slot.h = 1;
      this.update();
    } else if (!(slot.q || (!q0 && this._queued))) this._n = 0;
  }
}

/** `customElements.define` that no-ops when already registered. */
export function define(name: string, ctor: CustomElementConstructor): void {
  if (!customElements.get(name)) customElements.define(name, ctor);
}
