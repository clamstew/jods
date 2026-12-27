---
sidebar_position: 1
title: Sync a Store
description: Keep a store the same in several browsers, tabs or devices
---

# Sync a Store

`jods/sync` sends the changes in a store through a socket and applies the changes that come back. It sends only what changed.

```js
import { store } from "jods";
import { sync } from "jods/sync";

const board = store({ tasks: [], title: "Acorns" });
const socket = new WebSocket("wss://example.com/board");

const stop = sync(socket, board);
```

The other side can be another browser running the same code, with a server that passes each message on to the others.

## Between tabs

This needs no server:

```js
import { syncWithBroadcastChannel } from "jods/sync";

const stop = syncWithBroadcastChannel(board, "board");
```

## In React or Preact

Connect in an effect, and stop when the component goes away:

```jsx
import { useEffect } from "react"; // or "preact/hooks"
import { useJods } from "jods/react"; // or "jods/preact"
import { sync } from "jods/sync";
import { board } from "./board";

export function Board() {
  const { tasks } = useJods(board);

  useEffect(() => {
    const socket = new WebSocket("wss://example.com/board");
    const stop = sync(socket, board);
    return () => {
      stop();
      socket.close();
    };
  }, []);

  return <ul>{tasks.map(task => <li key={task.id}>{task.text}</li>)}</ul>;
}
```

In Remix and React Router this is the same code. Effects run only in the browser, so the server never opens a socket.

## In a Web Component

```js
class TaskBoard extends JodsElement {
  onconnect() {
    const socket = new WebSocket("wss://example.com/board");
    const stop = sync(socket, board);
    // The signal ends when the element leaves the page
    this.signal.addEventListener("abort", () => {
      stop();
      socket.close();
    });
  }
  render() {
    return html`<ul>
      ${board.tasks.map(task => html`<li key=${task.id}>${task.text}</li>`)}
    </ul>`;
  }
}
TaskBoard.define("task-board");
```

## Choose what may be shared

List the keys that may be sent and received. Everything else stays local:

```js
import { protect } from "jods/sync/protect";

sync(socket, board, {
  protect: protect({ allowKeys: ["tasks", "title"] }),
});
```

`allowPaths` does the same for nested values. Check incoming data with `validateSchema`. Your server must still check who may read and change what, because anyone can send it a message.

## Show the connection

Keep the status in its own store, so that it is not synced too:

```js
const connection = store({ status: "disconnected" });

sync(socket, board, {
  onConnectionStatusChange: status => {
    connection.status = status;
  },
  onError: error => console.error(error),
});
```

## When the connection drops

Changes made while the socket is closed are sent once it opens again. A browser `WebSocket` does not reopen by itself. Use a socket that does, such as the `reconnecting-websocket` package, and pass it to `sync` in the same way.

## When two people change the same value

jods does not merge text or settle conflicts. The last change to arrive wins, and two people who write at the same moment can each end up with the other's value. When that matters for the same field or text, or for offline edits that must merge, use [Yjs with Jods](../guides/yjs-crdt.md). Or let a server keep the final state and send it to everyone.

## Other transports

Anything that can send text and deliver `message` events works. For example, a shared worker:

```js
const port = worker.port; // from new SharedWorker("board.js")
port.start();

sync(
  {
    send: message => port.postMessage(message),
    addEventListener: (type, fn) => port.addEventListener(type, fn),
    removeEventListener: (type, fn) => port.removeEventListener(type, fn),
  },
  board
);
```

See the [Sync API Reference](./api-reference.md) for every option. To send less often, set `throttleMs`; it is 100 by default.
