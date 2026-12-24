import { Store, StoreState } from "../core/store";

/**
 * Minimal Zod-like schema shape used for per-event validation.
 *
 * `stream()` accepts anything exposing `safeParse` (preferred) or `parse`,
 * so Zod schemas work out of the box without a zod import. A plain
 * predicate function is also accepted as a `schema`.
 */
export interface SchemaLike {
  safeParse?: (
    data: unknown
  ) => { success: boolean; data?: any; error?: unknown };
  parse?: (data: unknown) => any;
}

/**
 * A validation schema for incoming events: either a {@link SchemaLike}
 * object (e.g. a Zod schema) or a predicate that returns `true` when the
 * event is valid.
 */
export type StreamSchema = SchemaLike | ((event: any) => boolean);

/**
 * A teardown function returned by {@link stream}. Calling it stops the
 * stream, detaches all listeners, and clears any pending throttle/batch
 * timers. Safe to call multiple times.
 */
export type StreamTeardown = () => void;

/**
 * Function source: receives an `emit` callback to push events into the
 * stream and an `onError` callback for reporting failures. May return its
 * own teardown function, which `stream()` will call on cleanup.
 */
export type StreamFunctionSource = (
  emit: (event: any) => void,
  onError: (err: Error) => void
) => StreamTeardown | void;

/**
 * The set of source types `stream()` can consume.
 *
 * Recognized automatically:
 * - `WebSocket`, `EventSource`, `BroadcastChannel` and other objects that
 *   dispatch `message` events via `addEventListener`
 * - DOM `EventTarget` / Node `EventEmitter` (supply `eventName`)
 * - `ReadableStream` (consumed via a reader)
 * - any `AsyncIterable` (consumed via `for await`)
 * - a plain function (see {@link StreamFunctionSource})
 */
export type StreamSource =
  | EventTarget
  | { addEventListener: (...args: any[]) => void }
  | {
      on: (...args: any[]) => void;
      off?: (...args: any[]) => void;
      removeListener?: (...args: any[]) => void;
    }
  | ReadableStream<any>
  | AsyncIterable<any>
  | StreamFunctionSource;

/**
 * Apply an event by mutating the store directly — the jods-native way.
 *
 * @example
 * ```ts
 * stream(socket, chat, (msg, store) => {
 *   store.messages.push(msg);
 * });
 * ```
 */
export type StreamApply<T extends StoreState> = (
  event: any,
  store: T & Partial<Store<T>>
) => void;

/**
 * Where each event should land in the store.
 *
 * - A dotted path string (`"messages"`, `"chat.messages"`) or key array
 *   (`["chat", "messages"]`): if the target is an array, the event is
 *   **pushed**; otherwise it is **assigned**.
 * - A function: mutate the store yourself (same as a 3rd-arg handler).
 */
export type StreamInto<T extends StoreState> =
  | string
  | string[]
  | StreamApply<T>;

/**
 * Configuration options for {@link stream}.
 */
export interface StreamOptions<T extends StoreState> {
  /**
   * Where each event goes. See {@link StreamInto}.
   * When omitted, the event object is shallow-merged into the store.
   *
   * @example into: "messages"
   * @example into: "chat.messages"
   * @example into: (msg, store) => { store.messages.push(msg) }
   */
  into?: StreamInto<T>;

  /**
   * Return `false` to drop an event before any further processing.
   * @example filter: (event) => event.type !== "heartbeat"
   */
  filter?: (event: any) => boolean;

  /**
   * Reshape or coerce an event before validation and apply.
   * @example transform: (event) => JSON.parse(event.data)
   */
  transform?: (event: any) => any;

  /**
   * Validate each event. Invalid events are skipped (and reported via
   * `onError`) rather than crashing the stream. Duck-typed Zod schemas
   * (`safeParse` / `parse`) work without importing zod.
   */
  schema?: StreamSchema;

  /**
   * Minimum time (ms) between applying batches of events. Events that
   * arrive within the window are queued and applied together on the next
   * flush (wrapped in `batch()` from `jods/batch`). `0` (default) applies immediately.
   */
  throttleMs?: number;

  /** @deprecated Use `throttleMs`, as in `jods/history` and `jods/sync`. */
  throttle?: number;

  /**
   * Coalesce queued applies into a single store notification when they
   * are flushed (wrapped in `batch()` from `jods/batch`). With no `throttleMs`, events
   * are coalesced within a microtask.
   * @default false
   */
  batch?: boolean;

  /**
   * When an event carries a string `data` payload (e.g. a `MessageEvent`
   * from a WebSocket), automatically `JSON.parse` it before the pipeline
   * runs. Parse errors are reported via `onError` and the event is skipped.
   * @default false
   */
  parseJson?: boolean;

  /**
   * Event name to listen for on `EventTarget` / `EventEmitter` sources.
   * Defaults to `"message"`.
   */
  eventName?: string;

  /**
   * When `true` (default), browser-only transports are skipped during
   * server-side rendering, returning a no-op teardown. Async iterables,
   * readable streams, Node `EventEmitter`s, and function sources always run.
   * @default true
   */
  ssrSafe?: boolean;

  /**
   * Use `requestAnimationFrame` (when available) instead of `setTimeout`
   * to schedule throttled flushes.
   * @default false
   */
  useRAF?: boolean;

  /**
   * Observability hook called with every event that survives parsing,
   * filtering, and transformation (before it is applied).
   */
  onMessage?: (event: any) => void;

  /**
   * Called whenever an event fails to process. The stream keeps running.
   */
  onError?: (err: Error, event?: any) => void;
}
