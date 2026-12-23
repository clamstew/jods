import { Store, StoreState } from "../core/store";
import { batch as runBatch } from "../batch";
import { debug } from "../utils/debug";
import { applyEvent } from "./apply";
import { attachSource, isBrowserOnlySource } from "./source";
import {
  StreamApply,
  StreamOptions,
  StreamTeardown,
} from "./types";

/**
 * Run a value through a {@link StreamSchema}. Returns the (possibly coerced)
 * value when valid, or `{ valid: false }` when it should be skipped.
 */
function validate(
  schema: NonNullable<StreamOptions<any>["schema"]>,
  event: any
): { valid: boolean; value?: any; message?: string } {
  if (typeof schema === "function") {
    return { valid: schema(event), value: event };
  }
  if (typeof schema.safeParse === "function") {
    const result = schema.safeParse(event);
    return result.success
      ? { valid: true, value: result.data ?? event }
      : { valid: false, message: "schema validation failed" };
  }
  if (typeof schema.parse === "function") {
    try {
      return { valid: true, value: schema.parse(event) };
    } catch (e) {
      return {
        valid: false,
        message: e instanceof Error ? e.message : "schema validation failed",
      };
    }
  }
  return { valid: true, value: event };
}

/**
 * Stream events from an async source into a jods store.
 *
 * `stream()` is a one-way, append-only transport. Unlike {@link sync}
 * (bidirectional) or `persist` (snapshot/restore), it only *receives*: it
 * injects remote events by mutating the store proxy directly — never via
 * JSON Patch. Each event flows through an optional pipeline —
 * `parseJson` → `filter` → `transform` → `schema` — then lands via `into`
 * (path / handler) or a shallow merge.
 *
 * @example Push into an array property
 * ```ts
 * import { stream } from "jods/stream";
 * stream(socket, chat, {
 *   into: "messages",
 *   transform: (m) => JSON.parse(m.data),
 * });
 * ```
 *
 * @example Custom apply handler
 * ```ts
 * stream(socket, chat, (msg, store) => {
 *   store.messages.push(msg);
 *   store.lastAt = Date.now();
 * });
 * ```
 *
 * @param source - any supported streaming source
 * @param store - the jods store to stream into
 * @param optionsOrApply - pipeline options, or an apply handler
 * @param maybeOptions - options when the 3rd argument is an apply handler
 * @returns a teardown function that stops the stream and releases resources
 */
export function stream<T extends StoreState>(
  source: any,
  store: Store<T>,
  options?: StreamOptions<T>
): StreamTeardown;
export function stream<T extends StoreState>(
  source: any,
  store: T & Partial<Store<T>>,
  options?: StreamOptions<T>
): StreamTeardown;
export function stream<T extends StoreState>(
  source: any,
  store: Store<T>,
  apply: StreamApply<T>,
  options?: Omit<StreamOptions<T>, "into">
): StreamTeardown;
export function stream<T extends StoreState>(
  source: any,
  store: T & Partial<Store<T>>,
  apply: StreamApply<T>,
  options?: Omit<StreamOptions<T>, "into">
): StreamTeardown;
export function stream<T extends StoreState>(
  source: any,
  store: T & Partial<Store<T>>,
  optionsOrApply?: StreamOptions<T> | StreamApply<T>,
  maybeOptions?: Omit<StreamOptions<T>, "into">
): StreamTeardown {
  const options: StreamOptions<T> =
    typeof optionsOrApply === "function"
      ? { ...maybeOptions, into: optionsOrApply }
      : optionsOrApply ?? {};

  const {
    into,
    filter,
    transform,
    schema,
    throttleMs = options.throttle ?? 0,
    batch = false,
    parseJson = false,
    eventName = "message",
    ssrSafe = true,
    useRAF = false,
    onMessage,
    onError,
  } = options;

  const isServer = typeof window === "undefined";
  if (ssrSafe && isServer && isBrowserOnlySource(source)) {
    debug.warn(
      "stream",
      "Skipping browser-only source during SSR (ssrSafe). " +
        "Initialize this stream on the client (e.g. in useEffect)."
    );
    return () => {};
  }

  let isActive = true;

  const reportError = (err: Error, event?: any) => {
    debug.error("stream", `${err.message}`);
    if (onError) {
      try {
        onError(err, event);
      } catch (e) {
        debug.error("stream", `Error in onError callback: ${e}`);
      }
    }
  };

  // ---- Backpressure: queue + scheduled flush ------------------------------

  let queue: any[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let rafId: number | null = null;
  const canRAF = useRAF && typeof requestAnimationFrame === "function";
  // Any coalesced flush (throttle window or batch mode) goes through
  // jods/batch so subscribers fire once per flush.
  const coalesce = throttleMs > 0 || batch;

  const flush = () => {
    timer = null;
    rafId = null;
    if (!isActive || queue.length === 0) return;

    const pending = queue;
    queue = [];

    const applyAll = () => {
      for (const event of pending) {
        try {
          applyEvent(store as T & Partial<Store<T>>, event, into);
        } catch (err) {
          reportError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    };

    if (coalesce) {
      runBatch(store as Store<T>, applyAll);
    } else {
      applyAll();
    }
  };

  const scheduleFlush = () => {
    if (timer !== null || rafId !== null) return;
    if (throttleMs > 0) {
      timer = setTimeout(flush, throttleMs);
    } else if (canRAF) {
      rafId = requestAnimationFrame(() => flush());
    } else if (batch) {
      timer = setTimeout(flush, 0);
    } else {
      flush();
    }
  };

  const enqueue = (event: any) => {
    queue.push(event);
    scheduleFlush();
  };

  // ---- Per-event pipeline -------------------------------------------------

  const handle = (raw: any) => {
    if (!isActive) return;

    try {
      let event = raw;

      if (parseJson) {
        const payload =
          event && typeof event === "object" && "data" in event
            ? event.data
            : event;
        if (typeof payload === "string") {
          try {
            event = JSON.parse(payload);
          } catch (e) {
            reportError(
              new Error(
                `Failed to JSON.parse stream message: ${
                  e instanceof Error ? e.message : String(e)
                }`
              ),
              raw
            );
            return;
          }
        }
      }

      if (filter && !filter(event)) {
        debug.log("stream", "Event rejected by filter");
        return;
      }

      if (transform) {
        event = transform(event);
      }

      if (schema) {
        const result = validate(schema, event);
        if (!result.valid) {
          reportError(
            new Error(result.message ?? "Event failed schema validation"),
            event
          );
          return;
        }
        event = result.value;
      }

      if (onMessage) {
        try {
          onMessage(event);
        } catch (e) {
          debug.error("stream", `Error in onMessage callback: ${e}`);
        }
      }

      enqueue(event);
    } catch (err) {
      reportError(err instanceof Error ? err : new Error(String(err)), raw);
    }
  };

  const detach = attachSource(
    source,
    handle,
    (err) => reportError(err),
    eventName
  );

  debug.log("stream", "Stream started");

  return () => {
    if (!isActive) return;
    isActive = false;

    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    queue = [];

    try {
      detach();
    } catch (e) {
      debug.error("stream", `Error during source teardown: ${e}`);
    }

    debug.log("stream", "Stream stopped and cleaned up");
  };
}
