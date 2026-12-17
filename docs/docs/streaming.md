---
sidebar_position: 1
title: Streaming
description: One-way event streaming from async sources into a jods store with jods.stream()
---

# 📡 Streaming with `stream()`

`stream()` is a one-way, append-only transport primitive. It continuously injects events from any external source — `WebSocket`, `BroadcastChannel`, `EventSource`, `ReadableStream`, an `AsyncIterable`, a Node `EventEmitter`, or a plain function — into a jods store in real time.

It is shipped as a **separate entry** so apps that never stream pay nothing:

```javascript
import { store } from "jods";
import { stream } from "jods/stream";
```

It complements the other transport primitives:

- **`stream()`** — receives only. Append-only, stateless, transformable. Great for chat feeds, telemetry, file chunks, and multi-tab fan-out.
- **`sync()`** — bidirectional. Detects local changes and sends them while applying remote ones.
- **`persist()`** — snapshots and restores full state to storage.

```javascript
import { store } from "jods";
import { stream } from "jods/stream";

const chat = store({ messages: [] });
const socket = new WebSocket("wss://chat.example.com");

const stop = stream(socket, chat, {
  parseJson: true,
  mapToPatch: (msg) => ({ op: "add", path: "/messages/-", value: msg.data }),
});

// later, when you're done:
stop();
```

## How it works

Every event flows through an optional pipeline before it touches the store:

```
parseJson → filter → transform → schema → mapToPatch → apply
```

Each stage is optional. Anything that throws — a malformed JSON payload, a rejecting schema, a buggy `transform` — is reported through `onError` and skipped, so a single bad message never tears down the stream.

The result of `mapToPatch` is applied to the store as either:

- a single **JSON Patch** operation, e.g. `{ op: "add", path: "/messages/-", value }`
- an **array** of JSON Patch operations
- a **partial object** (`Partial<T>`) that is merged into the store

Supported JSON Patch ops are `add`, `replace`, and `remove`, using JSON Pointer paths. The `-` token appends to an array (`/messages/-`).

If you omit `mapToPatch`, the (transformed) event itself is treated as the patch.

## Supported sources

| Source | Notes |
| --- | --- |
| `WebSocket`, `EventSource` | Listens for `message` events; payload is on `event.data` |
| `BroadcastChannel` | Same `message`-event shape; ideal for multi-tab |
| DOM `EventTarget` | Pass a custom `eventName` |
| Node `EventEmitter` | Pass a custom `eventName` (defaults to `"message"`) |
| `ReadableStream` | Consumed via a reader until the stream closes |
| `AsyncIterable` | Consumed with `for await` |
| `function` | `(emit, onError) => teardown` — fully pluggable |

## Options

| Option | Type | Description |
| --- | --- | --- |
| `filter` | `(event) => boolean` | Drop events that return `false` |
| `transform` | `(event) => any` | Reshape or coerce before validation |
| `mapToPatch` | `(event) => StreamPatch \| null` | Produce one or more patches (or `null` to skip) |
| `schema` | Zod-like or predicate | Validate each event; invalid events are skipped |
| `throttle` | `number` (ms) | Queue events and flush together at most once per window |
| `batch` | `boolean` | Apply each flush inside a single store batch |
| `parseJson` | `boolean` | `JSON.parse` string `event.data` payloads automatically |
| `eventName` | `string` | Event name for `EventTarget` / `EventEmitter` sources |
| `ssrSafe` | `boolean` (default `true`) | Skip browser-only sources during SSR |
| `useRAF` | `boolean` | Schedule throttled flushes with `requestAnimationFrame` |
| `onMessage` | `(event) => void` | Observability hook for surviving events |
| `onError` | `(err, event?) => void` | Called on any per-event failure |

## Examples

### File upload chunks

```javascript
const fileStore = store({ chunks: [] });

stream(file.stream(), fileStore, {
  mapToPatch: (chunk) => ({ op: "add", path: "/chunks/-", value: chunk }),
});
```

### Multi-tab coordination

```javascript
import { streamFromBroadcastChannel } from "jods/stream";

const stop = streamFromBroadcastChannel(sharedStore, "tabs", {
  mapToPatch: (event) => ({
    op: "replace",
    path: "/tabState",
    value: event.data,
  }),
});
```

### Schema-validated telemetry

```javascript
import { z } from "zod";

const schema = z.object({ id: z.string(), value: z.number() });

stream(socket, telemetry, {
  parseJson: true,
  schema,
  mapToPatch: (msg) => ({
    op: "add",
    path: `/readings/${msg.id}`,
    value: msg,
  }),
  onError: (err) => console.warn("dropped bad reading", err),
});
```

### Streaming HTTP / edge functions (NDJSON)

```javascript
import { stream, fromLineStream } from "jods/stream";

const res = await fetch("/api/events");
stream(fromLineStream(res.body), eventStore, {
  mapToPatch: (line) => ({ op: "add", path: "/events/-", value: line }),
});
```

## Backpressure

High-volume streams can overwhelm the UI. Use `throttle` to queue events and apply them in periodic flushes rather than on every message:

```javascript
stream(socket, store, {
  throttle: 200, // apply at most every 200ms
  batch: true, // coalesce each flush into one store transaction
  mapToPatch: (msg) => ({ op: "add", path: "/messages/-", value: msg.data }),
});
```

Queued events are **not** dropped — they are applied together on the next flush, preserving ordering.

## SSR safety

`stream()` is client-oriented. By default (`ssrSafe: true`) browser-only transports (`WebSocket`, `EventSource`, `BroadcastChannel`) are skipped on the server and return a no-op teardown, so it's safe to call during render. Initialize streams on the client, for example inside `useEffect` or `entry.client.tsx`. Async iterables, readable streams, Node `EventEmitter`s, and function sources still run on the server, since they are valid there.

## Cleanup

`stream()` returns a teardown function. Call it to detach listeners, cancel readers, and clear any pending throttle/batch timers. It is safe to call multiple times.

```javascript
const stop = stream(source, store, options);
// ...
stop();
```
