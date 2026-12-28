# API Reference

> Every option of jods/sync, and what it guarantees

# Sync API Reference

New here? Start with [Sync a Store](https://jods.run/sync/framework-integration.md).

## `sync(socket, store, options?)` {#sync}

Sends the changes in `store` through `socket`, and applies the changes that come back. Returns a function that stops both.

```js
import { store } from "jods";
import { sync } from "jods/sync";

const board = store({ tasks: [], title: "Acorns" });
const socket = new WebSocket("wss://example.com/board");

const stopSync = sync(socket, board);
```

`socket` is a `WebSocket`, a `BroadcastChannel`, or [any object that can send and receive text](#transports).

## Options {#options-reference}

**What is shared**

| Option | What it does |
| --- | --- |
| `protect` | `protect({ allowKeys, allowPaths, sensitiveKeys })` from `jods/sync/protect`. Without it, those old options throw |
| `filter` | `(changes) => boolean`. `false` drops the whole message for good |
| `receiveOnly` | `true` never sends |
| `prefix` | A name for this store, when several share one socket. Both sides need the same one. `"jods-sync"` by default |

**Checking and changing messages**

| Option | What it does |
| --- | --- |
| `validateSchema` | Checks what comes in, [see below](#validateschema) |
| `sanitize` | `(changes) => changes`, for what comes in |
| `mapToPatch`, `mapFromPatch` | `(changes) => changes`, for what goes out and what comes in |
| `onDiffSend` | `(message) => void`, before a message is sent |
| `onPatchReceive` | `(message) => message`, before it is applied. Return `null` to block it, or nothing to leave it as it is |
| `maxMessageSize` | The largest message to send, counted as 2 bytes per character. No limit by default (1 MB up to 5.2.1). [What happens with a larger one](#guarantees) |

**Timing and connection**

| Option | What it does |
| --- | --- |
| `throttleMs` | Collects changes for this long, then sends them together. 100 by default, 0 sends at once |
| `batchUpdates`, `batchTimeWindow` | With `true`, waits for this long as well. 300 ms by default |
| `onError` | `(error) => void` |
| `onConnectionStatusChange` | `(status) => void`, with `"connecting"`, `"connected"`, `"disconnected"` or `"error"` |
| `autoReconnect` | Calls `socket.reconnect()` after the connection drops, if the socket has that method. A browser `WebSocket` does not. `true` by default |
| `maxReconnectAttempts`, `reconnectDelay` | 5 tries by default, with 1000 ms before the first and longer waits after it |

### Paths {#security-options}

```js
import { protect } from "jods/sync/protect";

sync(socket, board, {
  protect: protect({
    allowKeys: ["tasks", "user"],
    allowPaths: ["user.name", "settings.*"],
    sensitiveKeys: ["password", "tasks.*.email"],
  }),
});
```

- `*` matches any one key, so `"messages.*.text"` allows only `text` on each message.
- `allowPaths` adds to `allowKeys`. A path below a key in `allowKeys` narrows that key: here only `name` of `user` is shared.
- **`sensitiveKeys` works in both directions.** Blocked values are not sent, even inside an object that is added, replaced or removed. Incoming changes cannot set or delete them.
- A blocked name without a dot, such as `"password"`, is blocked at any depth. A dotted path blocks that path and everything below it.
- A number in a blocked path, such as the `1` in `users.1.email`, blocks every numbered key in that place. In `allowPaths`, a number below the top level allows nothing. Use `*`.
- **Keep private values out of list items.** Put them in an object with the id as the key. When the other side removes an item, its blocked values go too, and after a remote delete in the middle of a list, a blocked value can end up next to another item.
- `mapToPatch` and `onDiffSend` run after this check. Do not add private values there.
- Do not use `__old`, `__new`, `__added`, `__removed` or `__circular` as keys in your data.

Your server must still check who may read and change what.

### `validateSchema` {#validateschema}

A schema with `parse()`, such as [Zod](https://jods.run/zod-integration.md), checks the state that the changes would lead to:

```js
import { j } from "jods/zod";

sync(socket, board, {
  validateSchema: j.object({
    title: j.string(),
    tasks: j.array(j.object({ id: j.string(), text: j.string() })),
  }),
});
```

If it throws, the whole message is dropped and `onError` is called. What the schema returns is not used, so defaults and transforms have no effect. `computed()` keys are left out of the check.

A function gets the changes themselves. Return `true` to accept them, or `{ valid, message }` to give a reason:

```js
sync(socket, board, {
  validateSchema: changes => !("role" in changes),
});
```

### The order of the checks {#order}

Incoming changes go through `mapFromPatch`, the path rules and `filter`, `validateSchema`, `sanitize`, `onPatchReceive`, and then the path rules again. An error in any of them drops the message and calls `onError`.

## What sync guarantees {#guarantees}

A write you make reaches the other side when all of these hold:

- **Both sides start with the same state.** Only changes are sent. From 6.0 on, a change inside an object that the other side does not have is skipped there. To fill a side that starts empty, send it the full state as plain `changes`, or call `patch(store, state)` there before `sync()`. After `sync()`, that patch is sent to everyone and replaces whole objects.
- **One side writes each key.** If two sides change the same key at about the same time, they can end up with different values. This includes adding to the same list: no item becomes a hole, but the order can differ and an item can be lost. Give each side its own key, or key items by id in an object.
- **Nobody deletes the object it is in.** When one side deletes an object while another changes something in it, the delete wins (from 6.0 on). The change does not bring back a part of the object.
- **Messages arrive in order.** WebSocket, `BroadcastChannel` and `MessagePort` do this. Separate `fetch` calls do not.
- **The socket stays open, or only the sender's closes.** Writes made while your socket is closed are sent when it opens again. Messages that others sent meanwhile are not repeated, so load the current state again after a disconnect. This covers one socket object that opens again. If you create a new socket and call `sync()` again, writes made in between are not sent.
- **It is not made while a remote change is being applied.** When a subscriber writes to the store in response to a remote change, that write does not send a message of its own, so that two sides cannot answer each other forever. It may go out with a later write, or not at all, so don't rely on it reaching the other side.
- **The message is not larger than `maxMessageSize`,** if you set one, and `filter` accepts it. Otherwise it is dropped. If that was a change in a list, later changes can reach another row on the other side, so load the state again.
- **Your server takes messages of that size.** If not, it usually closes the connection, and `onError` does not hear of the lost change. Raise the limit there (`maxHttpBufferSize` in Socket.io, 1 MB by default), or set `maxMessageSize` to it: then only that message is dropped, and `onError` is called. An `RTCDataChannel` has a limit too, `connection.sctp.maxMessageSize`.
- **A list can become an object, and an object a list** (from 4.8 on). When the side that writes has an older version, the other side gets a wrong value.
- **`undefined` arrives as in JSON** (from 4.6 on). A key set to `undefined` is missing on the other side, and a list item is `null` there. When the side that writes has 4.5 or older, a new key or item set to `undefined` arrives as `{}`.

**Thousands of rows?** A row that is added to a list or removed from it sends all rows behind it. Keep them in an object with the id as key, and give each row a number to sort by. Then only that row is sent.

## Messages {#syncmessage}

`send` gets this as JSON text, and incoming `event.data` must look the same:

```ts
interface SyncMessage<T> {
  clientId: string; // a message with your own id is ignored
  changes: Changes<T>;
  prefix?: string;
  timestamp?: number;
}
```

`changes` looks like what [`diff()`](https://jods.run/api-reference.md#diff) returns: `{ count: { __old: 1, __new: 2 } }`. `{ __added: value }` is a new key or list item, and `{ __removed: value }` a deleted one.

**A new value comes whole,** in `__new` or `__added`, with all the keys in it. If your own `filter` or `mapToPatch` looks for a key, look inside those too.

### `patch(target, changes)` {#patch}

Applies such changes to a store or an object, and returns it. A server can use it to keep its own copy:

```js
import { json, store } from "jods";
import { diff } from "jods/diff";
import { patch } from "jods/sync";

const local = store({ cards: [] });
const remote = store({ cards: [] });

const before = json(local);
local.cards.push("c1");
patch(remote, diff(before, json(local))); // remote.cards is ["c1"]
```

It also takes plain values, `{ count: 2 }`. The keys `__proto__`, `constructor` and `prototype`, and `computed()` keys, are skipped. From 6.0 on, a change inside an object or a list item that is not there is skipped too. A list or other value that is not a plain object is ignored, the same as `null`.

## Other transports {#transports}

`sync` needs an object with `send(text)`, and either `addEventListener` or `onmessage`:

```ts
interface SyncSocket {
  send: (text: string) => void;
  onmessage?: ((event: { data: string }) => void) | null;
  // type is "message", "open", "close" or "error"
  addEventListener?: (type: string, listener: (event: any) => void) => void;
  removeEventListener?: (type: string, listener: (event: any) => void) => void;
  readyState?: number | string;
}
```

### Tabs {#broadcastchannel}

```js
import { syncWithBroadcastChannel } from "jods/sync";
import { protect } from "jods/sync/protect";

const stopSync = syncWithBroadcastChannel(board, "board", {
  protect: protect({ allowKeys: ["title"] }),
});
```

`syncWithBroadcastChannel()` opens the channel, and closes it when you stop. From 4.8 on, you can also use a channel of your own: call `sync(channel, board)` and close it yourself.

### Workers and `MessagePort` {#workers}

```js
const worker = new Worker("/board-worker.js");

const stopSync = sync(
  {
    send: text => worker.postMessage(text),
    addEventListener: (type, fn) => worker.addEventListener(type, fn),
    removeEventListener: (type, fn) => worker.removeEventListener(type, fn),
  },
  board
);
```

For a `MessagePort`, also call `port.start()`.

### Server-Sent Events and `fetch` {#sse}

For servers without WebSockets. Messages come in through `EventSource` and go out with `fetch`:

```js
const source = new EventSource("/api/board/events");

const stopSync = sync(
  {
    send: text => {
      fetch("/api/board", { method: "POST", body: text });
    },
    addEventListener: (type, fn) => source.addEventListener(type, fn),
    removeEventListener: (type, fn) => source.removeEventListener(type, fn),
  },
  board,
  { throttleMs: 500 }
);
```

Two `fetch` calls can arrive in the wrong order. If that matters, send the next one after the last one is done.

### Socket.io {#socket-io}

```js
import { io } from "socket.io-client";

const socket = io("https://example.com");
let receive;

const stopSync = sync(
  {
    send: text => socket.emit("board", text),
    addEventListener: (type, fn) => {
      if (type !== "message") return;
      receive = text => fn({ data: text });
      socket.on("board", receive);
    },
    removeEventListener: type => {
      if (type === "message") socket.off("board", receive);
    },
  },
  board
);
```

### An iframe {#iframe}

Give `postMessage` the address of the other page, and check where messages come from:

```js
const origin = "https://widget.example.com";
const frame = document.querySelector("iframe");
let receive;

const stopSync = sync(
  {
    send: text => frame.contentWindow.postMessage(text, origin),
    addEventListener: (type, fn) => {
      if (type !== "message") return;
      receive = event => {
        if (event.origin === origin && event.source === frame.contentWindow) fn(event);
      };
      window.addEventListener("message", receive);
    },
    removeEventListener: type => {
      if (type === "message") window.removeEventListener("message", receive);
    },
  },
  board
);
```
