---
title: Save and share
description: Keep a store on the device, work offline, and show every change to everybody
---

# 🔗 Save and Share {#save-and-share}

`jods/live` keeps a store in step: on this device, in other tabs, and with everybody else through your server. You change your data as always, `todo.done = true`. You never write code that loads, saves or sends.

```js
import { store } from "jods";
import { history } from "jods/history";
import { saved, sync } from "jods/live";

const list = store({ todos: [] });
const mine = history(list); // undo, only for what was done on this page
sync(saved("list"), list); // on this device
const server = sync("/live", list); // everybody else
```

Each line works without the others.

## On this device {#on-this-device}

```js
import { store } from "jods";
import { saved, sync } from "jods/live";

const settings = store({ theme: "light", size: 16 });
sync(saved("settings"), settings);

settings.theme = "dark"; // still dark after a reload
```

- The next line after `sync()` already has what was saved. That counts more than what stands in the code. A key that is new in the code stays.
- Tabs with the same name follow each other at once.
- `computed()` values and functions are not saved.
- It uses `localStorage`, which holds about 5 MB. For one tab only: `saved("draft", sessionStorage)`.
- If the storage is full or blocked, the page goes on without it. The console says so.

## With everybody else {#with-everybody-else}

The server, in Node, with `ws` from npm:

```js
import { WebSocketServer } from "ws";
import { store } from "jods";
import { sync } from "jods/live";
import { file, serve } from "jods/live/server";

const list = store({ todos: [] });
sync(file("list.jsonl"), list); // before the first page connects

new WebSocketServer({ port: 3000 }).on("connection", socket => serve(socket, list));
```

The page: `sync("ws://localhost:3000", list)`. An address such as `/live` is on the server that the page comes from.

The server has a store like the page. When it writes `list.todos.push(…)`, everybody sees it.

**Offline** the page works on. What you do there is sent when the connection is back, at the latest 8 seconds after the server is. With `saved()`, that is also true after a reload.

`sync()` gives back what you need to show it. Read both in `render()`:

```js
class OnlineSign extends JodsElement {
  render() {
    return html`${server.open ? "Online" : "Offline"}${server.waiting ? `, ${server.waiting} not sent yet` : ""}`;
  }
}
```

`server()` ends it.

## Undo {#undo}

`history(list)` takes back only what was done on this page. If somebody else has changed the same thing since, their change stays. Deleting a row and taking that back gives you the row with everything that others did in it meanwhile.

One turn of your code is one step, and so is typing in one field without a pause.

## Two people at once {#two-people}

| They do | Everybody gets |
| --- | --- |
| Change two fields of one row | Both |
| Change the same field | The later one, as a whole. Two texts are not merged |
| Add a row each | Both rows |
| Move a row, and change it | Both |
| Delete a row, and change it | The row is gone. Undo brings it back with the change |
| Add a tag each, to a list of texts | Both tags |

## Rules for shared data {#rules}

1. **Every row has an `id` that nobody else can make:** `crypto.randomUUID()`. Not `length + 1`.
2. **Do not count with `total++`.** Two people who do it at once count one. Give each vote a row or a name in a list, and count those with `computed()`.
3. **A card that moves between columns:** one list, and a field `column`. Not a list for each column.
4. **What only this page needs is in another store:** a filter, the row that is open. Of that row keep the `id`.

## Who may see and do what {#who-may}

Whoever connects gets all of the store. So use one store for each room, and find out who it is before you call `serve()`:

```js
const rooms = new Map();
const room = name => {
  if (!rooms.has(name)) {
    const board = store({ tasks: [] });
    sync(file(`${name}.jsonl`), board);
    rooms.set(name, board);
  }
  return rooms.get(name);
};

server.on("connection", (socket, request) => {
  const user = whoIs(request); // yours: read the cookie
  if (!user) return socket.close();
  serve(socket, room(user.team), {
    canWrite: (path, value) => user.isAdmin || path[0] === "tasks",
  });
});
```

`canWrite` hears of each change. A row stands in `path` with its `id`: `["tasks", "x7", "title"]`. What is deleted has the value `undefined`, and a row that is new or moved is there as a whole. If it says no, the change goes back on the page that made it, and nobody else sees it. It has to answer at once: a Promise or an error counts as no.

**Say what is allowed, not what is forbidden.** `path[2] !== "locked"` does not protect that field: somebody can also send the whole row, and then `path` ends at its `id`.

```js
canWrite: path => path[0] === "tasks" && path[2] === "done" // may tick, nothing else
```

## What it is not for {#limits}

- **Large data.** It is for a board, a list, a form for a team: up to about 1 MB. Each page gets all of it.
- **One text that two people write together.** Use [Yjs](./yjs-crdt) for that.
- **Opening the page itself without a connection.** That needs a service worker.
- **Being away for more than 30 days.** When the server starts, it forgets what was deleted longer ago than that. A tab that slept for longer can bring it back.
