---
sidebar_position: 1
title: Streaming
description: One-way event streaming from async sources into a jods store with stream() from jods/stream
---

# 📡 Streaming with `stream()`

`stream()` is a one-way, append-only transport. It is **not WebSocket-only**. Any supported source can push events into a jods store by **mutating the store proxy directly**.

Supported sources include `WebSocket`, `EventSource` (SSE), `BroadcastChannel`, DOM `EventTarget`, Node `EventEmitter`, `ReadableStream`, `AsyncIterable`, and a plain callback function.

It ships as a **separate entry** so apps that never stream pay nothing:

```javascript
import { store } from "jods";
import { stream } from "jods/stream";
```

It complements the other transport primitives:

- **`stream()`** - receives only. Append-only and transformable. Great for chat feeds, telemetry, file chunks, and multi-tab fan-out.
- **`sync()`** - bidirectional. Detects local changes and sends them while applying remote ones.
- **`persist()`** - snapshots and restores full state to storage.

```javascript
import { store } from "jods";
import { stream } from "jods/stream";

const chat = store({ messages: [] });
const socket = new WebSocket("wss://chat.example.com");

const stop = stream(socket, chat, {
  into: "messages",
  transform: (m) => JSON.parse(m.data),
});

// later, when you're done:
stop();
```

## How it works

Every event flows through an optional pipeline before it touches the store:

```
parseJson → filter → transform → schema → apply
```

Each stage is optional. Anything that throws - a malformed JSON payload, a rejecting schema, a buggy `transform` - is reported through `onError` and skipped. A single bad message never tears down the stream.

### Where data goes (`into`)

| `into` | Behavior |
| --- | --- |
| `"messages"` / `"chat.messages"` / `["chat","messages"]` | If the target is an **array**, **push** the event; otherwise **assign** it |
| `(event, store) => { ... }` | Mutate the store yourself |
| omitted | **Shallow-merge** the event object into the store |

You can also pass the mutate handler as the 3rd argument (options as 4th):

```javascript
stream(socket, chat, (msg, store) => {
  store.messages.push(msg);
  store.lastAt = Date.now();
});
```

## Supported sources

| Source | Notes |
| --- | --- |
| `WebSocket`, `EventSource` | Listens for `message` events; payload is on `event.data` |
| `BroadcastChannel` | Same `message`-event shape; ideal for multi-tab |
| DOM `EventTarget` | Pass a custom `eventName` |
| Node `EventEmitter` | Pass a custom `eventName` (defaults to `"message"`) |
| `ReadableStream` | Consumed via a reader until the stream closes |
| `AsyncIterable` | Consumed with `for await` |
| `function` | `(emit, onError) => teardown` - fully pluggable |

## Options

| Option | Type | Description |
| --- | --- | --- |
| `into` | `string \| string[] \| (event, store) => void` | Where each event lands (see above) |
| `filter` | `(event) => boolean` | Drop events that return `false` |
| `transform` | `(event) => any` | Reshape or coerce before validation |
| `schema` | Zod-like or predicate | Validate each event; invalid events are skipped |
| `throttleMs` | `number` (ms) | Queue events and flush together at most once per window |
| `batch` | `boolean` | Coalesce each flush into one `batch(store, fn)` from `jods/batch` |
| `parseJson` | `boolean` | `JSON.parse` string `event.data` payloads automatically |
| `eventName` | `string` | Event name for `EventTarget` / `EventEmitter` sources |
| `ssrSafe` | `boolean` (default `true`) | Skip browser-only sources during SSR |
| `useRAF` | `boolean` | Schedule throttled flushes with `requestAnimationFrame` |
| `onMessage` | `(event) => void` | Observability hook for surviving events |
| `onError` | `(err, event?) => void` | Called on any per-event failure |

## 🧪 Transport examples

### 1. HTTP streaming (`ReadableStream` / NDJSON)

`fromLineStream` turns a byte `ReadableStream` into an async generator of JSON values, one per newline-delimited line:

```javascript
import { store } from "jods";
import { stream, fromLineStream } from "jods/stream";

const eventStore = store({ events: [] });

const res = await fetch("/api/events");
if (!res.body) throw new Error("missing response body");

const stop = stream(fromLineStream(res.body), eventStore, {
  into: "events",
});
```

You can also pass `res.body` itself when chunks are already decoded objects. For UTF-8 NDJSON over HTTP, prefer `fromLineStream`.

### 2. `EventSource` (SSE)

```javascript
import { store } from "jods";
import { stream } from "jods/stream";

const live = store({ ticks: [] });
const source = new EventSource("/api/ticks");

const stop = stream(source, live, {
  into: "ticks",
  parseJson: true, // JSON.parse string event.data
});
```

### 3. `BroadcastChannel`

```javascript
import { store } from "jods";
import { stream, streamFromBroadcastChannel } from "jods/stream";

const shared = store({ tabState: null });

// Convenience helper (opens and closes the channel for you)
const stop = streamFromBroadcastChannel(shared, "tabs", {
  into: "tabState",
  transform: (event) => event.data,
});

// Or wire the channel yourself
const channel = new BroadcastChannel("tabs");
stream(channel, shared, {
  into: "tabState",
  transform: (event) => event.data,
});
```

### 4. `AsyncIterable`

```javascript
import { store } from "jods";
import { stream } from "jods/stream";

const feed = store({ items: [] });

async function* poll() {
  while (true) {
    const res = await fetch("/api/next");
    yield await res.json();
  }
}

const stop = stream(poll(), feed, { into: "items" });
```

### 5. Callback sources

A function source receives `emit` and `onError`. Return a teardown if you need cleanup:

```javascript
import { store } from "jods";
import { stream } from "jods/stream";

const sensor = store({ reading: null });

const stop = stream(
  (emit, onError) => {
    const id = setInterval(async () => {
      try {
        const res = await fetch("/api/sensor");
        emit(await res.json());
      } catch (err) {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    }, 1000);

    return () => clearInterval(id);
  },
  sensor,
  { into: "reading" }
);
```

## More examples

### File upload chunks

```javascript
const fileStore = store({ chunks: [] });

stream(file.stream(), fileStore, { into: "chunks" });
```

### Schema-validated telemetry

```javascript
import { z } from "zod";

const schema = z.object({ id: z.string(), value: z.number() });

stream(socket, telemetry, {
  parseJson: true,
  schema,
  into: (msg, store) => {
    store.readings[msg.id] = msg;
  },
  onError: (err) => console.warn("dropped bad reading", err),
});
```

## Backpressure

High-volume streams can overwhelm the UI. Use `throttleMs` to queue events and apply them in periodic flushes. Every coalesced flush (throttle or `batch: true`) runs inside `batch(store, fn)` from `jods/batch`, so subscribers fire **once per flush**:

```javascript
stream(socket, store, {
  into: "messages",
  throttleMs: 200,
  transform: (m) => JSON.parse(m.data),
});
```

Queued events are **not** dropped - they are applied together on the next flush, preserving ordering.

## SSR safety

`stream()` is client-oriented. By default (`ssrSafe: true`) browser-only transports (`WebSocket`, `EventSource`, `BroadcastChannel`) are skipped on the server and return a no-op teardown. Initialize streams on the client, for example inside `useEffect` or `entry.client.tsx`. Async iterables, readable streams, Node `EventEmitter`s, and function sources still run on the server.

## Cleanup

`stream()` returns a teardown function. Call it to detach listeners, cancel readers, and clear any pending throttle/batch timers. It is safe to call multiple times.

```javascript
const stop = stream(source, store, options);
// ...
stop();
```
