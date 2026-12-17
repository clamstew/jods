import { Store, StoreState } from "../core/store";
import { debug } from "../utils/debug";
import { applyStreamPatch } from "./patch";
import { attachSource, isBrowserOnlySource } from "./source";
import { StreamOptions, StreamPatch, StreamTeardown } from "./types";

/**
 * Run a value through a {@link StreamSchema}. Returns the (possibly coerced)
 * value when valid, or `{ valid: false }` when it should be skipped.
 */
function validate(
  schema: NonNullable<StreamOptions<any>["schema"]>,
  event: any
): { valid: boolean; value?: any; message?: string } {
  // Predicate function form.
  if (typeof schema === "function") {
    return { valid: schema(event), value: event };
  }
  // Zod-like safeParse (preferred — never throws).
  if (typeof schema.safeParse === "function") {
    const result = schema.safeParse(event);
    return result.success
      ? { valid: true, value: result.data ?? event }
      : { valid: false, message: "schema validation failed" };
  }
  // Zod-like parse (throws on failure).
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
  // Unknown schema shape — let it through rather than silently dropping data.
  return { valid: true, value: event };
}

/**
 * Stream events from an async source into a jods store.
 *
 * `stream()` is a one-way, append-only transport primitive. Unlike
 * {@link sync} (bidirectional) or `persist` (snapshot/restore), it only
 * *receives*: it injects remote events into a store in real time and never
 * sends local state back. Each event flows through an optional pipeline —
 * `parseJson` → `filter` → `transform` → `schema` → `mapToPatch` — before
 * being applied to the store as a JSON Patch or partial merge.
 *
 * It is transport-agnostic and works with `WebSocket`, `EventSource`,
 * `BroadcastChannel`, DOM `EventTarget`s, Node `EventEmitter`s,
 * `ReadableStream`s, any `AsyncIterable`, or a plain function source.
 *
 * @example WebSocket chat feed
 * ```ts
 * import { stream } from "jods/stream";
 * const socket = new WebSocket("wss://chat.example.com");
 * const stop = stream(socket, chatStore, {
 *   parseJson: true,
 *   mapToPatch: (msg) => ({ op: "add", path: "/messages/-", value: msg.data }),
 * });
 * // later: stop();
 * ```
 *
 * @example Multi-tab sync via BroadcastChannel
 * ```ts
 * import { stream } from "jods/stream";
 * const channel = new BroadcastChannel("tabs");
 * stream(channel, sharedStore, {
 *   mapToPatch: (event) => ({ op: "replace", path: "/tabState", value: event.data }),
 * });
 * ```
 *
 * @param source - any supported streaming source
 * @param store - the jods store to stream into
 * @param options - pipeline and backpressure configuration
 * @returns a teardown function that stops the stream and releases resources
 */
export function stream<T extends StoreState>(
  source: any,
  store: T & Partial<Store<T>>,
  options: StreamOptions<T> = {}
): StreamTeardown {
  const {
    filter,
    transform,
    mapToPatch,
    schema,
    throttle = 0,
    batch = false,
    parseJson = false,
    eventName = "message",
    ssrSafe = true,
    useRAF = false,
    onMessage,
    onError,
  } = options;

  // SSR safety: skip browser-only transports on the server.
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

  let queue: Array<StreamPatch<T>> = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let rafId: number | null = null;
  const canRAF = useRAF && typeof requestAnimationFrame === "function";

  const flush = () => {
    timer = null;
    rafId = null;
    if (!isActive || queue.length === 0) return;

    const pending = queue;
    queue = [];

    const applyAll = () => {
      for (const p of pending) {
        try {
          applyStreamPatch(store, p);
        } catch (err) {
          reportError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    };

    if (batch && typeof store.batch === "function") {
      // Coalesce the whole flush into one notification.
      store.batch(applyAll, "jods-stream-flush");
    } else {
      applyAll();
    }
  };

  const scheduleFlush = () => {
    if (timer !== null || rafId !== null) return;
    if (throttle > 0) {
      timer = setTimeout(flush, throttle);
    } else if (canRAF) {
      rafId = requestAnimationFrame(() => flush());
    } else if (batch) {
      // No throttle but batching requested: coalesce within a microtask.
      timer = setTimeout(flush, 0);
    } else {
      // No throttle, no batch: apply immediately.
      flush();
    }
  };

  const enqueue = (patch: StreamPatch<T>) => {
    queue.push(patch);
    scheduleFlush();
  };

  // ---- Per-event pipeline -------------------------------------------------

  const handle = (raw: any) => {
    if (!isActive) return;

    try {
      let event = raw;

      // Optional convenience JSON parsing of `event.data` string payloads.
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
            return; // Skip malformed message; keep the stream alive.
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
          return; // Skip invalid event.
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

      const patch: StreamPatch<T> | null | undefined = mapToPatch
        ? mapToPatch(event)
        : (event as StreamPatch<T>);

      if (patch === null || patch === undefined) {
        debug.log("stream", "mapToPatch produced no patch; skipping");
        return;
      }

      enqueue(patch);
    } catch (err) {
      reportError(err instanceof Error ? err : new Error(String(err)), raw);
    }
  };

  // ---- Attach to the source ----------------------------------------------

  const detach = attachSource(
    source,
    handle,
    (err) => reportError(err),
    eventName
  );

  debug.log("stream", "Stream started");

  // ---- Teardown -----------------------------------------------------------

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
