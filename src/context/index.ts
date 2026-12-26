/**
 * Optional W3C `context-request` helpers (`jods/context`).
 *
 * `provide` / `consume` share a store (or any value) down a tree, including
 * across Shadow DOM. A descendant only needs the ancestor store reference
 * once: `JodsElement` already tracks store keys read in `render()`.
 * Import from `jods/context` so unused apps pay 0 bytes on `jods` and
 * `jods/element`.
 *
 * Propagation: a matching provider calls `stopImmediatePropagation()`.
 * `stopPropagation()` also stops ancestor providers, and is a few gzip
 * bytes smaller, but two same-key listeners on one host would both answer
 * one `context-request`. The W3C Context Community Group (2025-05) and
 * `@lit/context` recommend `stopImmediatePropagation()` for that case.
 *
 * @example
 * ```ts
 * import { provide, consume } from "jods/context";
 *
 * provide(host, "tabs", tabs, { signal: host.signal });
 * const found = consume<typeof tabs>(child, "tabs");
 * ```
 */

const REQ = "context-request"; // REQ: W3C / Lit event type

/** Lit / W3C CG `context-request` event shape. Detail lives on the event, not `event.detail`. */
export type ContextRequestEventDetail<T = unknown> = {
  readonly context: unknown;
  readonly callback: (value: T, unsubscribe?: () => void) => void;
  readonly subscribe?: boolean;
};

/**
 * Provide `value` for `key` on `host`. Optional `{ signal }` (for example
 * `this.signal`) removes the listener when the signal aborts.
 * Returns a function that removes the listener.
 */
export function provide<T>(
  host: EventTarget,
  key: unknown,
  value: T,
  options?: { signal?: AbortSignal }
): () => void {
  const on = (e: Event) => {
    // on: context-request listener
    const ev = e as Event & ContextRequestEventDetail<T>; // ev: typed request
    if (ev.context !== key) return;
    // stopImmediatePropagation: also skips later listeners on this same host.
    // stopPropagation would still hide this request from ancestors.
    ev.stopImmediatePropagation();
    ev.callback(value);
  };
  host.addEventListener(REQ, on, options);
  return () => host.removeEventListener(REQ, on);
}

/** Nearest `provide` for `key`, or `undefined`. */
export function consume<T>(el: EventTarget, key: unknown): T | undefined;
/** Nearest `provide` for `key`, or `fallback` when nobody answers. */
export function consume<T>(el: EventTarget, key: unknown, fallback: T): T;
export function consume<T>(
  el: EventTarget,
  key: unknown,
  fallback?: T
): T | undefined {
  let found: T | undefined; // found: value from the provider callback
  let hit = 0; // hit: a provider answered
  const ev = new Event(REQ, { bubbles: true, composed: true }) as Event &
    ContextRequestEventDetail<T> & {
      context: unknown;
      callback: (v: T) => void;
    };
  ev.context = key;
  ev.callback = (v) => {
    // v: provided value
    found = v;
    hit = 1;
  };
  el.dispatchEvent(ev);
  return hit ? found : fallback;
}
