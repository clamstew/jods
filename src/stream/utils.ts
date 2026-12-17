import { Store, StoreState } from "../core/store";
import { stream } from "./core";
import { StreamOptions, StreamTeardown } from "./types";

/**
 * Convenience wrapper that streams messages from a `BroadcastChannel` into a
 * store — handy for one-way multi-tab coordination.
 *
 * @example
 * ```ts
 * import { streamFromBroadcastChannel } from "jods/stream";
 * const stop = streamFromBroadcastChannel(sharedStore, "tabs", {
 *   mapToPatch: (event) => ({ op: "replace", path: "/tabState", value: event.data }),
 * });
 * ```
 *
 * @param store - the jods store to stream into
 * @param channelName - the BroadcastChannel name
 * @param options - standard {@link StreamOptions}
 * @returns a teardown that stops the stream and closes the channel
 */
export function streamFromBroadcastChannel<T extends StoreState>(
  store: T & Partial<Store<T>>,
  channelName: string,
  options: StreamOptions<T> = {}
): StreamTeardown {
  const channel = new BroadcastChannel(channelName);
  const stop = stream(channel, store, options);
  return () => {
    stop();
    channel.close();
  };
}

/**
 * Adapt a `fetch` response body (or any byte `ReadableStream`) into an async
 * generator of decoded JSON values, one per newline-delimited line (NDJSON).
 * Useful for consuming streaming HTTP/edge endpoints with {@link stream}.
 *
 * @example
 * ```ts
 * import { stream, fromLineStream } from "jods/stream";
 * const res = await fetch("/api/events");
 * stream(fromLineStream(res.body!), store, {
 *   mapToPatch: (line) => ({ op: "add", path: "/events/-", value: line }),
 * });
 * ```
 */
export async function* fromLineStream(
  readable: ReadableStream<Uint8Array>
): AsyncGenerator<unknown, void, unknown> {
  const reader = readable.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIndex = buffer.indexOf("\n");
      while (newlineIndex !== -1) {
        const line = buffer.slice(0, newlineIndex).trim();
        buffer = buffer.slice(newlineIndex + 1);
        if (line) yield JSON.parse(line);
        newlineIndex = buffer.indexOf("\n");
      }
    }
    const tail = buffer.trim();
    if (tail) yield JSON.parse(tail);
  } finally {
    reader.releaseLock();
  }
}
