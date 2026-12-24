---
sidebar_position: 2
title: API Reference
description: Complete reference for the jods sync API
---

# Sync API Reference

The `sync` API enables bidirectional state synchronization between jods stores. It is **not WebSocket-only**. Any object shaped like `SyncSocket` (`send` + `onmessage`, optionally `addEventListener` / `removeEventListener`) works.

That includes WebSockets, a thin `BroadcastChannel` adapter, `MessagePort` / workers, SSE-in plus `fetch` POST-out bridges, and custom transports.

```javascript
import { store } from "jods";
import { sync } from "jods/sync";
```

## Basic Usage

```javascript
import { store } from "jods";
import { sync } from "jods/sync";

// Create a store
const myStore = store({
  count: 0,
  text: "Hello World",
  user: {
    name: "User",
    preferences: {
      theme: "light",
    },
  },
});

// Connect to a WebSocket
const socket = new WebSocket("wss://example.com");

// Start syncing store with the socket
const stopSync = sync(socket, myStore);

// Later, to stop syncing
stopSync();
```

## API Signature

```typescript
function sync<T extends StoreState>(
  socket: SyncSocket,
  store: T,
  options?: SyncOptions<T>
): () => void;
```

### Parameters

- **socket** (`SyncSocket`): A socket-like object with messaging capabilities
- **store** (`T`): A jods store created with the `store` function
- **options** (`SyncOptions<T>`): Optional configuration options
- **Returns**: A function that stops syncing and removes all listeners

## Type Definitions

### SyncSocket

Any object that provides the following methods:

```typescript
interface SyncSocket {
  // Send a message as a string
  send: (msg: string) => void;

  // Optional onmessage handler
  onmessage?: ((event: any) => void) | null;

  // Optional addEventListener/removeEventListener methods
  addEventListener?: (
    type: "message",
    fn: (event: { data: string }) => void
  ) => void;

  removeEventListener?: (
    type: "message",
    fn: (event: { data: string }) => void
  ) => void;

  // Optional readyState property (like WebSocket)
  readyState?: number | string;
}
```

This interface is compatible with:

- WebSocket
- BroadcastChannel via `syncWithBroadcastChannel` or a thin `send`/`postMessage` adapter
- Worker / `MessagePort` messaging
- iframe postMessage (with an adapter)
- SSE-in + `fetch` POST-out bridges for serverless hosts
- Custom transport mechanisms

A raw browser `BroadcastChannel` has `postMessage`, not `send`. Use `syncWithBroadcastChannel` from `jods/sync`, or wrap the channel so `send` calls `postMessage`.

### SyncOptions

```typescript
interface SyncOptions<T extends StoreState> {
  /**
   * Number of milliseconds to wait before sending updates (throttling)
   * @default 100
   */
  throttleMs?: number;

  /**
   * Prefix for message type, useful for multiplexing multiple stores on one socket
   * @default "jods-sync"
   */
  prefix?: string;

  /**
   * Filter function to selectively sync parts of the store
   * Return true to allow changes, false to block them
   */
  filter?: (changes: Changes<T>) => boolean;

  /**
   * Called when a diff is sent to the remote
   */
  onDiffSend?: (message: SyncMessage<T>) => void;

  /**
   * Called when a patch is received from the remote, before it is applied
   * Return a message to apply it instead, null to block the patch,
   * or nothing to apply it as received. Throwing also blocks it
   */
  onPatchReceive?: (message: SyncMessage<T>) => SyncMessage<T> | null | void;

  /**
   * Error handler for sync operations
   */
  onError?: (err: Error) => void;

  /**
   * Only receive updates, never send local changes
   * @default false
   */
  receiveOnly?: boolean;

  /**
   * Array of top-level keys that are allowed to be synced (for security)
   * If provided, only these properties will be synced
   */
  allowKeys?: Array<keyof T>;

  /**
   * Array of nested property paths that are allowed to be synced
   * Examples: ["user.settings", "preferences.*"]
   */
  allowPaths?: string[];

  /**
   * Array of property paths that should never be synced
   * Takes precedence over allowKeys and allowPaths
   * Examples: ["user.apiKey", "secrets"]
   */
  sensitiveKeys?: string[];

  /**
   * Maximum size of messages in bytes
   * @default 1048576 (1MB)
   */
  maxMessageSize?: number;

  /**
   * Validates incoming changes before they are applied
   * A schema with parse() (such as Zod) checks the resulting state
   * A function gets the raw changes and returns true or false
   */
  validateSchema?:
    | { parse: (state: any) => unknown }
    | ((changes: Changes<T>) => boolean | { valid: boolean; message?: string });
}
```

### SyncMessage

The message format used by the sync API:

```typescript
interface SyncMessage<T extends StoreState> {
  /** Unique ID for the client that sent the message */
  clientId: string;

  /** Changes to apply to the store */
  changes: Changes<T>;

  /** Optional message namespace/channel */
  prefix?: string;

  /** Optional timestamp for debugging */
  timestamp?: number;
}
```

## `patch(target, changes)`

`sync()` applies remote updates with `patch()`. You can also call `patch()` yourself. It mutates `target` in place and returns it.

`patch()` accepts plain nested updates and the marker objects produced by `diff()`:

- `{ __old, __new }` replaces a value, including `null`, `false`, `0`, `""`, arrays, and nested objects
- `{ __added: value }` writes a new object key or array item
- `{ __removed: value }` deletes an object key or array item
- Nested object and array-index diffs recurse into the current value. When there is no object or list to change, for example because it was deleted, a nested diff is skipped. A plain value without markers is set whole
- `{ removed: null }` still deletes a key for older callers
- `__proto__`, `constructor`, and `prototype` keys are ignored
- Read-only `computed()` keys are skipped in outgoing sync diffs and ignored when applying patches, including nested objects and array elements. Incoming patches from older peers that still contain `computed()` keys do not throw, and remaining writable keys still apply. Array elements that already hold `computed()` properties are merged in place so those properties stay attached and reactive.

```javascript
import { store, diff, json } from "jods";
import { patch } from "jods/sync";

const local = store({ cards: [] });
const remote = store({ cards: [] });

local.cards.push("c1");
patch(remote, diff(json({ cards: [] }), json(local)));
// remote.cards is ["c1"]
```

Array diffs keep a dense array. Trailing removals shrink `length`. Reorders and splices rewrite the affected indices. If the target list changed meanwhile, an index past its end adds at the end, and a removal closes its gap. A slot set to `undefined` stays empty.

## Options Reference

### Security Options

#### `allowKeys`

Limits which top-level properties can be synced:

```javascript
// Only sync these properties
const stopSync = sync(socket, store, {
  allowKeys: ["messages", "users", "status"],
});
```

#### `allowPaths`

Controls which nested properties can be synced:

```javascript
// Only sync these nested paths
const stopSync = sync(socket, store, {
  allowPaths: [
    "user.profile", // Allow all of user.profile
    "settings.theme", // Allow only settings.theme
    "messages.*", // Allow all properties under messages
  ],
});
```

`*` matches any one key, so `"messages.*.text"` allows only `text` on each message. Paths add to `allowKeys`. A path below a key in `allowKeys` narrows that key: with `allowKeys: ["user"]` and `allowPaths: ["user.name"]`, only `user.name` syncs.

#### `sensitiveKeys`

Prevents specific properties from being synced:

```javascript
// Never sync these properties, even if they're under allowKeys
const stopSync = sync(socket, store, {
  allowKeys: ["user", "settings"],
  sensitiveKeys: ["user.apiKey", "user.password", "settings.authToken"],
});
```

The rule applies in both directions. Blocked values are not sent, even inside a parent that is added, replaced, or removed. Incoming changes cannot set or delete them: if the remote replaces or removes `user`, the local `user.password` stays.

- A dotted path blocks that path and everything below it. `*` matches any one key: `"users.*.email"`.
- A name without a dot, such as `"password"`, is blocked at any depth.
- A number in a blocked path, such as the `1` in `users.1.email`, blocks every numbered key in that place, in lists and in objects. List items move, so a position can't name one item. In `allowPaths` a number below the top level allows nothing. Use `*`.
- Don't use `__old`, `__new`, `__added`, `__removed` or `__circular` as keys in your data. They mark changes in messages.
- A dot always starts a new level, so a key that has a dot in its own name can't be blocked. Rename the key.
- When the remote removes a whole list item, blocked values inside it go too. List changes are sent by index, so a remote delete in the middle of a list can leave a blocked value next to a different item. Keep private values in an object keyed by id instead of inside list items.
- `mapToPatch` and `onDiffSend` run after this check. Do not add private values there.

#### `validateSchema`

Validates incoming data against a schema:

```javascript
import { z } from "zod";
// or import { j } from "jods/zod";

const schema = z.object({
  messages: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      user: z.string(),
    })
  ),
  users: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
    })
  ),
});

const stopSync = sync(socket, store, {
  validateSchema: schema,
});
```

A schema with `parse()` checks the state the changes would produce, without `computed()` keys. If it throws, the whole message is rejected and `onError` is called. The parsed output is not used, so defaults and transforms do not change the store. The state is JSON, so a `Date` is text there: use `z.coerce.date()`, not `z.date()`.

You can also pass a function. It gets the raw changes, which use the `diff()` markers described above (`{ __old, __new }`), so do not run a state schema on them. Return `true` to accept. Anything else, or a throw, rejects the message:

```javascript
const stopSync = sync(socket, store, {
  validateSchema: (changes) => !("role" in changes),
});
```

### Performance Options

#### `throttleMs`

Controls how frequently updates are sent:

```javascript
const stopSync = sync(socket, store, {
  throttleMs: 300, // Send at most one update every 300ms
});
```

#### `maxMessageSize`

Prevents transmitting excessively large messages:

```javascript
const stopSync = sync(socket, store, {
  maxMessageSize: 100 * 1024, // 100KB max
});
```

### Event Handlers

#### `onDiffSend`

Called before sending changes to the remote:

```javascript
const stopSync = sync(socket, store, {
  onDiffSend: (message) => {
    console.log("Sending changes:", message.changes);
    // Optionally modify message
  },
});
```

#### `onPatchReceive`

Called when receiving changes, before applying them:

```javascript
const stopSync = sync(socket, store, {
  onPatchReceive: (message) => {
    console.log("Received changes:", message.changes);

    // Changes use diff() markers, or plain values from other senders
    const { count } = message.changes;
    if ((count?.__new ?? count) < 0) return null; // Block the patch

    // Return a message to apply it instead, or nothing to apply it as received
  },
});
```

Incoming changes go through these steps in order: `mapFromPatch`, path rules and `filter`, `validateSchema`, `sanitize`, `onPatchReceive`, then the path rules once more. A throw in any of them rejects the message and calls `onError`. They must answer at once. An `async` `onPatchReceive` cannot block or replace a patch, because it returns a promise and jods does not wait for it.

#### `onError`

Called when synchronization encounters an error:

```javascript
const stopSync = sync(socket, store, {
  onError: (error) => {
    console.error("Sync error:", error);
    store.status = "error";
  },
});
```

### Special Options

#### `prefix`

Multiplexes multiple stores over the same socket:

```javascript
// Same socket, different prefixes
const stopUserSync = sync(socket, userStore, {
  prefix: "users",
});

const stopMessageSync = sync(socket, messageStore, {
  prefix: "messages",
});
```

#### `receiveOnly`

Creates a read-only sync that never sends changes:

```javascript
// Only receive updates, never send
const stopSync = sync(socket, store, {
  receiveOnly: true,
});
```

#### `filter`

Provides custom filtering logic:

```javascript
const stopSync = sync(socket, store, {
  filter: (changes) => {
    // Only sync if certain conditions are met
    // List changes are keyed by index and have no length
    if (Object.keys(changes.hugeArray ?? {}).length > 1000) {
      return false; // Don't sync huge changes to this list
    }
    return true; // Sync everything else
  },
});
```

`filter` accepts or rejects the whole message. Everything in a rejected message is skipped for good, not kept for later. To pause sync, call `stopSync()` and load the state again when you resume.

## What sync guarantees

A write you make reaches the other side when all of these hold:

- **Both sides start with the same state.** Only changes are sent. A change inside an object that the other side does not have is skipped there. To fill a side that starts empty, send it the full state as plain `changes`, or call `patch(store, state)` there before `sync()`. After `sync()`, that patch is sent to everyone and replaces whole objects.
- **One side writes each key.** If two sides change the same key at about the same time, they can end up with different values. This includes adding to the same list: no item becomes a hole, but the order can differ, and an item can be lost or appear twice. Give each side its own key, or key items by id in an object.
- **Nobody deletes the object it is in.** When one side deletes an object while another changes something in it, the delete wins. The change does not bring back a part of the object.
- **Messages arrive in order.** WebSocket, `BroadcastChannel` and `MessagePort` do this. Separate `fetch` calls do not.
- **The socket stays open, or only the sender's closes.** Writes made while your socket is closed are sent when it opens again. Messages that others sent meanwhile are not repeated, so load the current state again after a disconnect. This covers one socket object that opens again. If you create a new socket and call `sync()` again, writes made in between are not sent.
- **It is not made while a remote change is being applied.** When a subscriber writes to the store in response to a remote change, that write does not send a message of its own, so that two sides cannot answer each other forever. It may go out with a later write, or not at all, so don't rely on it reaching the other side.
- **The message is not larger than `maxMessageSize`,** and `filter` accepts it. Otherwise it is dropped.
- **A list stays a list.** Replacing a list with an object, or an object with a list, is not carried over. Use a different key for each.

## Example: Secure Chat Application

```javascript
import { store } from "jods";
import { sync } from "jods/sync";

// Create chat store
const chatStore = store({
  messages: [],
  users: [],
  privateNotes: {}, // Should not be synced
  authToken: "", // Should not be synced
  status: "disconnected",
});

// Connect to chat server
const socket = new WebSocket("wss://chat.example.com");

// Start secure sync
const stopSync = sync(socket, chatStore, {
  // Only sync messages, users and status
  allowKeys: ["messages", "users", "status"],

  // Never sync these sensitive paths
  sensitiveKeys: ["messages.*.privateFlag", "users.*.email"],

  // Limit update frequency
  throttleMs: 300,

  // Handle connection errors
  onError: (err) => {
    console.error("Sync error:", err);
    chatStore.status = "error";
  },

  // Filter outgoing messages
  onDiffSend: (message) => {
    // Log outgoing data
    console.log("Syncing:", Object.keys(message.changes));
  },

  // Validate incoming data
  onPatchReceive: (message) => {
    // Strip HTML tags from every incoming string
    return JSON.parse(JSON.stringify(message), (key, value) =>
      typeof value === "string" ? value.replace(/<[^>]*>/g, "") : value
    );
  },
});

// Update store - changes will be synced
chatStore.status = "connected";
chatStore.messages.push({
  id: 1,
  text: "Hello!",
  timestamp: Date.now(),
});

// Won't be synced (not in allowKeys)
chatStore.privateNotes = { todo: "Remember to buy milk" };
chatStore.authToken = "jwt-token-123";

// Clean up when done
stopSync();
socket.close();
```

## 🧪 Non-WebSocket transports

### 1. `BroadcastChannel` (tab-to-tab)

```javascript
import { store } from "jods";
import { syncWithBroadcastChannel } from "jods/sync";

const sharedStore = store({
  theme: "light",
  count: 0,
});

// Opens a BroadcastChannel, adapts it to SyncSocket, and syncs
const stopSync = syncWithBroadcastChannel(sharedStore, "app-state", {
  allowKeys: ["theme", "count"],
});

sharedStore.count++;
// later: stopSync();
```

Manual adapter if you already own the channel:

```javascript
import { sync } from "jods/sync";

const channel = new BroadcastChannel("app-state");

const channelSocket = {
  send: (msg) => channel.postMessage(msg),
  onmessage: null,
  addEventListener: (type, listener) => channel.addEventListener(type, listener),
  removeEventListener: (type, listener) =>
    channel.removeEventListener(type, listener),
};

const stopSync = sync(channelSocket, sharedStore, { autoReconnect: false });
```

### 2. `MessagePort` / workers

Prefer the `onmessage` path when adapting a worker or `MessagePort`. `sync` assigns `socket.onmessage` when `addEventListener` is absent:

```javascript
import { store } from "jods";
import { sync } from "jods/sync";

const workerStore = store({ jobs: [], status: "idle" });
const worker = new Worker("/workers/sync-worker.js");

const portSocket = {
  send: (msg) => worker.postMessage(msg),
  onmessage: null,
};

// Forward worker messages into the SyncSocket onmessage hook
worker.onmessage = (event) => {
  if (!portSocket.onmessage) return;
  const data =
    typeof event.data === "string" ? event.data : JSON.stringify(event.data);
  portSocket.onmessage({ data });
};

const stopSync = sync(portSocket, workerStore, {
  allowKeys: ["jobs", "status"],
});
```

The same pattern works with a `MessagePort` from `MessageChannel` or a SharedWorker port. `sync` expects string payloads on `event.data` (JSON sync messages).

### 3. SSE-in + `fetch` POST-out (serverless-friendly)

Many hosts expose Server-Sent Events inbound and plain HTTP outbound. Bridge them into one `SyncSocket`:

```javascript
import { store } from "jods";
import { sync } from "jods/sync";

const board = store({ cards: [], revision: 0 });

function createSseFetchSocket(sseUrl, postUrl) {
  const source = new EventSource(sseUrl);
  const messageListeners = new Set();

  const dispatch = (event) => {
    const payload = { data: event.data };
    for (const listener of messageListeners) listener(payload);
    if (socket.onmessage) socket.onmessage(payload);
  };

  source.addEventListener("message", dispatch);

  const socket = {
    send: (msg) => {
      // Fire-and-forget POST; sync already serialized the SyncMessage
      void fetch(postUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: msg,
      });
    },
    onmessage: null,
    addEventListener: (type, listener) => {
      if (type === "message") messageListeners.add(listener);
    },
    removeEventListener: (type, listener) => {
      if (type === "message") messageListeners.delete(listener);
    },
    close: () => {
      source.removeEventListener("message", dispatch);
      source.close();
      messageListeners.clear();
    },
  };

  return socket;
}

const socket = createSseFetchSocket("/api/sync/events", "/api/sync/push");
const stopSync = sync(socket, board, {
  allowKeys: ["cards", "revision"],
  throttleMs: 200,
});
```

## Transport Adapters

### Socket.io Adapter

```javascript
function createSocketIOAdapter(socket) {
  return {
    send: (message) => {
      socket.emit("jods-sync", JSON.parse(message));
    },
    addEventListener: (type, listener) => {
      if (type === "message") {
        socket.on("jods-sync", (data) => {
          listener({ data: JSON.stringify(data) });
        });
      }
    },
    removeEventListener: (type) => {
      if (type === "message") {
        socket.off("jods-sync");
      }
    },
  };
}

// Usage
import io from "socket.io-client";
const socket = io("https://example.com");
const adapter = createSocketIOAdapter(socket);
const stopSync = sync(adapter, store);
```

### iframe postMessage Adapter

```javascript
function createIframeAdapter(iframe) {
  const handler = (event) => {
    if (
      event.source === iframe.contentWindow &&
      event.data &&
      event.data.type === "jods-sync"
    ) {
      if (adapter.onmessage) {
        adapter.onmessage({ data: JSON.stringify(event.data.payload) });
      }

      const listeners = adapter.eventListeners?.get("message") || [];
      listeners.forEach((fn) =>
        fn({ data: JSON.stringify(event.data.payload) })
      );
    }
  };

  window.addEventListener("message", handler);

  const adapter = {
    eventListeners: new Map([["message", []]]),
    onmessage: null,

    send: (message) => {
      iframe.contentWindow.postMessage(
        {
          type: "jods-sync",
          payload: JSON.parse(message),
        },
        "*"
      );
    },

    addEventListener: (type, fn) => {
      if (type === "message") {
        if (!adapter.eventListeners.has(type)) {
          adapter.eventListeners.set(type, []);
        }
        adapter.eventListeners.get(type).push(fn);
      }
    },

    removeEventListener: (type, fn) => {
      if (type === "message" && adapter.eventListeners.has(type)) {
        const listeners = adapter.eventListeners.get(type);
        const index = listeners.indexOf(fn);
        if (index !== -1) {
          listeners.splice(index, 1);
        }
      }
    },

    close: () => {
      window.removeEventListener("message", handler);
      adapter.eventListeners.clear();
    },
  };

  return adapter;
}

// Usage
const iframe = document.getElementById("my-iframe");
const adapter = createIframeAdapter(iframe);
const stopSync = sync(adapter, store);
```
