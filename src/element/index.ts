/**
 * Optional Web Components helper (`jods/element`).
 *
 * Sugar over the plain `store.subscribe` + `queueMicrotask` pattern:
 * subscribe on connect, unsubscribe on disconnect, coalesce renders into
 * one microtask. No templating, no diffing, no shadow DOM requirement.
 *
 * Does not import jods core — keep `{ store }` bundle size unchanged.
 *
 * Keep this file tiny: `declare` fields + no `#` privates (avoids esbuild helpers).
 */

/** Minimal store shape: anything with `subscribe` that returns unsubscribe. */
export type JodsStoreLike = {
  subscribe(fn: (...args: unknown[]) => void): () => void;
};

/**
 * Base class for light-DOM custom elements backed by one or more jods stores.
 *
 * Subclasses set `store` (or `stores`) and implement `render()`, reading the
 * **live** store (not the snapshot args from `subscribe`). Prefer `onconnect`
 * / `ondisconnect` over overriding the lifecycle callbacks so you never have
 * to remember `super`.
 */
export class JodsElement extends HTMLElement {
  /** Single store to subscribe to. Ignored when `stores` is set. */
  declare store?: JodsStoreLike;
  /** Multiple stores; a change in any of them schedules one re-render. */
  declare stores?: JodsStoreLike[];
  /** @internal active unsubscribers; null when detached */
  declare _subs?: Array<() => void> | null;
  /** @internal microtask coalesce flag */
  declare _queued?: boolean;

  /** Called from `connectedCallback` (including reconnect). Guard with `this.built` for one-time DOM setup. */
  onconnect?(): void;
  /** Called from `disconnectedCallback` after unsubscribing. */
  ondisconnect?(): void;
  /** Patch the DOM from the live store. Called sync on connect, then coalesced via microtask. */
  render?(): void;

  connectedCallback(): void {
    // Guard connect-without-disconnect (custom elements don't do this normally).
    if (this._subs) return;

    this.onconnect?.();

    const stores = this.stores ?? (this.store ? [this.store] : []);
    // subscribe() fires immediately: keep `first` true for the whole map so
    // each store's initial callback can track deps via render().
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
      if (!this._queued) return; // disconnected meanwhile
      this._queued = false;
      this.render?.();
    });
  }
}

/**
 * `customElements.define` that no-ops when the name is already registered
 * (handy for HMR / repeated define in tests).
 */
export function define(name: string, ctor: CustomElementConstructor): void {
  if (!customElements.get(name)) {
    customElements.define(name, ctor);
  }
}
