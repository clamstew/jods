import { debug } from "../utils/debug";
import {
  StreamFunctionSource,
  StreamSource,
  StreamTeardown,
} from "./types";

/**
 * Is this object a `ReadableStream` (or close enough to use a reader)?
 */
function isReadableStream(source: any): source is ReadableStream<any> {
  return !!source && typeof source.getReader === "function";
}

/**
 * Is this object an `AsyncIterable`?
 */
function isAsyncIterable(source: any): source is AsyncIterable<any> {
  return !!source && typeof source[Symbol.asyncIterator] === "function";
}

/**
 * Is this a Node-style `EventEmitter` (has `on` plus a removal method)?
 */
function isEventEmitter(source: any): boolean {
  return (
    !!source &&
    typeof source.on === "function" &&
    (typeof source.off === "function" ||
      typeof source.removeListener === "function")
  );
}

/**
 * Does this object dispatch events via `addEventListener`
 * (WebSocket, EventSource, BroadcastChannel, DOM EventTarget, ...)?
 */
function isEventTargetLike(source: any): boolean {
  return !!source && typeof source.addEventListener === "function";
}

/**
 * Heuristic: a source that can only run in the browser. Async iterables,
 * readable streams, Node `EventEmitter`s, and function sources are all
 * valid server-side, so they are explicitly excluded.
 */
export function isBrowserOnlySource(source: any): boolean {
  if (typeof source === "function") return false;
  if (isReadableStream(source) || isAsyncIterable(source)) return false;
  if (isEventEmitter(source)) return false;
  return isEventTargetLike(source);
}

/**
 * Attach to any supported {@link StreamSource} and forward each raw event
 * to `emit`. Returns a teardown that detaches listeners / cancels readers.
 *
 * @param source - the stream source
 * @param emit - called with each raw event/chunk
 * @param onError - called when the source itself errors
 * @param eventName - event name for EventTarget/EventEmitter sources
 */
export function attachSource(
  source: StreamSource,
  emit: (event: any) => void,
  onError: (err: Error) => void,
  eventName = "message"
): StreamTeardown {
  // 1. Function source — fully user-controlled.
  if (typeof source === "function") {
    debug.log("stream", "Attaching function source");
    const teardown = (source as StreamFunctionSource)(emit, onError);
    return typeof teardown === "function" ? teardown : () => {};
  }

  // 2. ReadableStream — consume via a reader.
  if (isReadableStream(source)) {
    debug.log("stream", "Attaching ReadableStream source");
    const reader = source.getReader();
    let active = true;

    (async () => {
      try {
        while (active) {
          const { done, value } = await reader.read();
          if (done) break;
          if (active) emit(value);
        }
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    })();

    return () => {
      active = false;
      try {
        reader.cancel().catch(() => {});
      } catch {
        /* reader already released */
      }
    };
  }

  // 3. AsyncIterable — consume via for-await.
  if (isAsyncIterable(source)) {
    debug.log("stream", "Attaching AsyncIterable source");
    const iterator = source[Symbol.asyncIterator]();
    let active = true;

    (async () => {
      try {
        while (active) {
          const { done, value } = await iterator.next();
          if (done) break;
          if (active) emit(value);
        }
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    })();

    return () => {
      active = false;
      try {
        iterator.return?.();
      } catch {
        /* iterator does not support early return */
      }
    };
  }

  // 4. addEventListener-style (WebSocket, EventSource, BroadcastChannel, DOM).
  if (isEventTargetLike(source)) {
    debug.log("stream", `Attaching event-target source on "${eventName}"`);
    const target = source as {
      addEventListener: (type: string, fn: (event: any) => void) => void;
      removeEventListener?: (type: string, fn: (event: any) => void) => void;
    };

    const messageHandler = (event: any) => emit(event);
    const errorHandler = (event: any) =>
      onError(
        event instanceof Error ? event : new Error("Stream source error")
      );

    target.addEventListener(eventName, messageHandler);
    target.addEventListener("error", errorHandler);

    return () => {
      target.removeEventListener?.(eventName, messageHandler);
      target.removeEventListener?.("error", errorHandler);
    };
  }

  // 5. Node EventEmitter.
  if (isEventEmitter(source)) {
    debug.log("stream", `Attaching EventEmitter source on "${eventName}"`);
    const emitter = source as {
      on: (type: string, fn: (...args: any[]) => void) => void;
      off?: (type: string, fn: (...args: any[]) => void) => void;
      removeListener?: (type: string, fn: (...args: any[]) => void) => void;
    };

    const messageHandler = (data: any) => emit(data);
    const errorHandler = (err: any) =>
      onError(err instanceof Error ? err : new Error(String(err)));

    emitter.on(eventName, messageHandler);
    emitter.on("error", errorHandler);

    const remove =
      emitter.off?.bind(emitter) ?? emitter.removeListener?.bind(emitter);

    return () => {
      remove?.(eventName, messageHandler);
      remove?.("error", errorHandler);
    };
  }

  // Unsupported.
  const err = new Error(
    "jods.stream: unsupported source. Expected a WebSocket, EventSource, " +
      "BroadcastChannel, EventTarget, EventEmitter, ReadableStream, " +
      "AsyncIterable, or function."
  );
  onError(err);
  return () => {};
}
