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

/** Paint-tracking slots kept off the public declaration. */
interface ElPaint {
  _t?: (() => void)[] | null;
  _p?: boolean;
  _d?: boolean;
  _h?: boolean;
}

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
    const self = this as JodsElement & ElPaint;
    self._h = !this._built;
    if (!this._built) {
      this._built = true;
      const o = (this.constructor as { shadow?: ShadowOpt }).shadow;
      this._root = o
        ? this.shadowRoot || this.attachShadow(o === true ? { mode: "open" } : o)
        : this;
      this.build?.(this._root);
    }
    this.onconnect?.();
    const ss = this.stores || (this.store ? [this.store] : []);
    self._t = withSubscriberBag(() => {
      this._subs = ss.map((s) =>
        s.subscribe(() => {
          if (self._p) self._d = true;
          else {
            self._h = false;
            this.update();
          }
        })
      );
    });
    this._paint();
  }

  disconnectedCallback(): void {
    const self = this as JodsElement & ElPaint;
    this._subs?.forEach((u) => u());
    this._subs = self._t = null;
    this._queued = self._p = self._d = false;
    this._spins = 0;
    this.ondisconnect?.();
  }

  /** try/catch + spin cap (8) so a throwing/looping render cannot brick the element. */
  _paint(): void {
    const self = this as JodsElement & ElPaint;
    if ((this._spins = (this._spins || 0) + 1) > 8) {
      this._spins = 0;
      self._d = false;
      if (process.env.NODE_ENV !== "production")
        console.warn("[jods/element] render spin cap");
      return;
    }
    const run = () => {
      const hold = self._h;
      self._h = false;
      self._p = true;
      self._d = false;
      try {
        this.render?.();
      } catch (e) {
        console.error(e);
      }
      self._p = false;
      if (self._d && !hold) {
        self._h = true;
        this.update();
      } else {
        self._d = false;
        if (!this._queued) this._spins = 0;
      }
    };
    const t = self._t;
    if (!t?.length) run();
    else runWithSubscriberBag(t, run);
  }
}

/** `customElements.define` that no-ops when already registered. */
export function define(name: string, ctor: CustomElementConstructor): void {
  if (!customElements.get(name)) customElements.define(name, ctor);
}
