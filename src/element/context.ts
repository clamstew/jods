/** Shadow-crossing store sharing: W3C `context-request` + `ancestor`. */

const REQ = "context-request"; // REQ: event type (W3C / Lit)

/** Lit / W3C CG `context-request` event shape. */
export type ContextRequestEventDetail<T = unknown> = {
  readonly context: unknown;
  readonly callback: (value: T, unsubscribe?: () => void) => void;
  readonly subscribe?: boolean;
};

/** Provide `value` for `key`; optional `{ signal }` (e.g. `this.signal`). */
export function provide<T>(
  host: EventTarget,
  key: unknown,
  value: T,
  options?: { signal?: AbortSignal }
): () => void {
  // on: context-request listener
  const on = (e: Event) => {
    const ev = e as Event & ContextRequestEventDetail<T>; // ev: typed request
    if (ev.context !== key) return;
    ev.stopPropagation();
    ev.callback(value);
  };
  host.addEventListener(REQ, on, options);
  return () => host.removeEventListener(REQ, on);
}

/** Nearest `provide` for `key`, or `fallback`. */
export function consume<T>(el: EventTarget, key: unknown): T | undefined;
export function consume<T>(el: EventTarget, key: unknown, fallback: T): T;
export function consume<T>(
  el: EventTarget,
  key: unknown,
  fallback?: T
): T | undefined {
  let found: T | undefined; // found: value from provider callback
  let hit = 0; // hit: whether a provider answered
  const ev = new Event(REQ, { bubbles: true, composed: true }) as Event &
    ContextRequestEventDetail<T> & { context: unknown; callback: (v: T) => void };
  ev.context = key;
  ev.callback = (v) => {
    found = v;
    hit = 1;
  };
  el.dispatchEvent(ev);
  return hit ? found : fallback;
}

/** Closest ancestor (constructor or selector), crossing Shadow DOM. */
export function ancestor<T extends Element>(
  el: Node,
  match: new (...args: any[]) => T
): T | null;
export function ancestor<T extends Element = Element>(
  el: Node,
  selector: string
): T | null;
export function ancestor(
  el: Node,
  match: (new (...args: any[]) => Element) | string
): Element | null {
  let n: any = el; // n: current node in the walk
  const byCtor = typeof match != "string"; // byCtor: constructor vs selector
  while ((n = n.parentNode || n.host))
    if (byCtor ? n instanceof match : n.matches?.(match)) return n;
  return null;
}
