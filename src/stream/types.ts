import { StoreState } from "../core/store";
import { Changes } from "../sync/patch";

/**
 * A single RFC 6902-style JSON Patch operation.
 *
 * Only the `add`, `replace`, and `remove` operations are supported, which
 * covers the common append/update/delete cases for streaming. Paths use
 * JSON Pointer syntax (e.g. `/messages/-`, `/users/42`). The special `-`
 * token appends to an array.
 */
export interface JSONPatchOperation {
  op: "add" | "replace" | "remove";
  /** JSON Pointer path, e.g. `/messages/-` or `/users/42`. */
  path: string;
  /** Value for `add` / `replace` operations. Ignored for `remove`. */
  value?: any;
}

/**
 * The result of `mapToPatch` (or a raw stream message when no mapper is set).
 *
 * It can be:
 * - a single {@link JSONPatchOperation}
 * - an array of {@link JSONPatchOperation}
 * - a `Changes<T>` / `Partial<T>` object that is merged into the store
 */
export type StreamPatch<T extends StoreState> =
  | JSONPatchOperation
  | JSONPatchOperation[]
  | Changes<T>
  | Partial<T>;

/**
 * Minimal Zod-like schema shape used for per-event validation.
 *
 * `stream()` accepts anything exposing `safeParse` (preferred) or `parse`,
 * so Zod schemas work out of the box, but you can supply any compatible
 * validator. A plain predicate function is also accepted as a `schema`.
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
 * Configuration options for {@link stream}.
 */
export interface StreamOptions<T extends StoreState> {
  /**
   * Return `false` to drop an event before any further processing.
   * @example filter: (event) => event.type !== "heartbeat"
   */
  filter?: (event: any) => boolean;

  /**
   * Reshape or coerce an event before validation and patching.
   * @example transform: (event) => ({ id: event.userId, value: event.payload })
   */
  transform?: (event: any) => any;

  /**
   * Convert an event into one or more patches applied to the store.
   * If omitted, the (transformed) event is treated as a `Changes<T>` /
   * `Partial<T>` object and merged into the store.
   * @example mapToPatch: (msg) => ({ op: "add", path: "/messages/-", value: msg })
   */
  mapToPatch?: (event: any) => StreamPatch<T> | null | undefined;

  /**
   * Validate each event. Invalid events are skipped (and reported via
   * `onError`) rather than crashing the stream. Zod schemas are supported.
   */
  schema?: StreamSchema;

  /**
   * Minimum time (ms) between applying batches of events. Acts as
   * backpressure: events that arrive within the window are queued and
   * applied together on the next tick rather than dropped. `0` (default)
   * applies synchronously.
   */
  throttle?: number;

  /**
   * Coalesce all queued patches into a single store notification when they
   * are flushed (wrapped in `store.batch()` when available).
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
   * Defaults to `"message"`. Ignored for sockets that already dispatch
   * `message` events, readable streams, async iterables, and functions.
   */
  eventName?: string;

  /**
   * When `true` (default), browser-only transports (those that rely on
   * `addEventListener` with no async-iterator/reader/`on` interface) are
   * skipped during server-side rendering, returning a no-op teardown.
   * Async iterables, readable streams, Node `EventEmitter`s, and function
   * sources always run, since they are valid on the server.
   * @default true
   */
  ssrSafe?: boolean;

  /**
   * Use `requestAnimationFrame` (when available) instead of `setTimeout`
   * to schedule throttled flushes. Falls back to `setTimeout` on the
   * server or when unsupported.
   * @default false
   */
  useRAF?: boolean;

  /**
   * Observability hook called with every event that survives parsing,
   * filtering, and transformation (before it is turned into a patch).
   */
  onMessage?: (event: any) => void;

  /**
   * Called whenever an event fails to process (parse error, schema
   * rejection, throwing transform/mapToPatch, source error, ...). The
   * stream keeps running.
   */
  onError?: (err: Error, event?: any) => void;
}
