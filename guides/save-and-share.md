# Save and share

> Keep a store on the device, work offline, and show every change to everybody

# 🔗 Save and Share {#save-and-share}

One line keeps a store on this device and in every open tab. One more line shares it with everybody else through your server. You change your data as always, `todo.done = true`. You never write code that loads, saves or sends.

| The store is for | You import | You write |
| --- | --- | --- |
| This device | `persist` from `jods/live` | `persist(settings, "settings")` |
| Everybody | `persist` and `sync` from `jods/live` | `persist(list, "list")` and `sync(list, "/live")` |

## On this device {#on-this-device}

```js
import { store } from "jods";
import { persist } from "jods/live";

const settings = store({ theme: "light", size: 16 });
persist(settings, "settings");

settings.theme = "dark"; // still dark after a reload
```

- **The next line already has what was saved.** That counts more than what stands in the code. A key that is new in the code stays, and one that somebody has deleted stays away. A change made while those saved lines are read, including when the page comes back from the cache, is kept.
- **From the first change on, each change is saved.** If you change `size: 16` in the code later, whoever has changed something before keeps 16. So texts and options that belong to your code stay outside of the store.
- **Tabs with the same name follow each other at once.** If two of them change different things, [both stay](#two-people).
- **Each change is saved by itself,** under keys that begin with `jods:`. What version 6 saved as JSON under the same key is not loaded. [Take it over](https://jods.run/upgrading.md#saved-data) once if you need it.
- Functions are not saved. A `computed()` that your code puts into the store is there again after a reload, but not one in a row that somebody has added. For a value of each row write a function, `const total = line => line.price * line.count`, and show `total(line)`.
- A date comes back as text.
- It uses `localStorage`, which holds about 5 MB. Only until the tab is closed: `persist(draft, "draft", sessionStorage)`.
- `persist()` gives back a function that ends it. What you changed right before that is still saved. A change made just before the page is hidden is saved too.

**What should not be saved** goes into a store of its own:

```js
const board = store({ cards: [] });
const view = store({ filter: "", openId: null }); // only here, only now
persist(board, "board");
```

Never save a password or a token: every script on the page can read it.

**If the storage is full or blocked,** the page goes on without it, and the console says so. To show it, read `open`:

```js
const device = persist(board, "board");
// in render():
html`${!device.open && html`<p>Not saved on this device</p>`}`;
```

**When your code needs another shape,** change the data after `persist()`:

```js
persist(settings, "settings");
// Before, size was a text such as "16px"
if (typeof settings.size === "string") settings.size = parseInt(settings.size);
```

What an older version of your app saved is loaded as it is. So if your page cannot work without a list, say so in the same place: `if (!Array.isArray(board.cards)) board.cards = [];`. If the data saved by jods/live is damaged, `persist()` first copies that line to `<key>.backup`, then reports it through `onError`. The copy key is the persist key plus `.backup`, with no `jods:` prefix. For `persist(todos, "todos")` that key is `todos.backup`. Only the first backup is kept. This covers bad JSON, and JSON that is not a saved line, including `{}`, a bad `ops` list, a `done` that is not a list, and `{"of":123}`. A damaged line is backed up whenever applying it fails, including a line such as `{"all":1,"ops":0}`. `persist()` does not write over the damaged line until something changes. If the backup itself cannot be written, `onError` first receives that write `Error`, then the `Error` for the damaged line, and the damaged line stays. Later changes are still saved. If `onError` throws, the other saved lines still load.

```js
localStorage.getItem("todos.backup")
```

**Sign out:** take out the keys that begin with `jods:` and end with `/settings`, take out `settings.backup` too, write a key that only sign-out changes, and then `location.reload()`. Does the same click change data too, as `app.user = null`? Then call `flush()` first, or that change saves everything again. Other open tabs still have the data. With this line, once in your app, they go too. Do not listen for a removed `jods:` key: a normal save takes old keys out when it joins them.

```js
for (const key of Object.keys(localStorage)) {
  if (key.startsWith("jods:") && key.endsWith("/settings")) localStorage.removeItem(key);
}
localStorage.removeItem("settings.backup");
localStorage.setItem("signed-out", String(Date.now()) + Math.random());
location.reload();
```

```js
addEventListener("storage", e => e.key === "signed-out" && location.reload());
```

**On a server** it does nothing. If your server makes the HTML, call it after the first render, in React with `useEffect(() => persist(draft, "draft"), [])`. Otherwise that render shows something else than the server did.

## With everybody else {#with-everybody-else}

```js
import { store } from "jods";
import { history } from "jods/history";
import { persist, sync } from "jods/live";

const list = store({ todos: [] });
const mine = history(list); // undo, only for what was done on this page
persist(list, "list"); // on this device, also what the server does not have yet
const server = sync(list, "/live"); // everybody else
```

Each line works without the others. Here `persist()` comes from `jods/live` too: it saves each change by itself, so that it can be sent later. It saves the first content of the store as well, before anybody changes something.

The server, in Node. Run `npm install ws`, save this as `server.mjs`, and start it with `node server.mjs`:

```js
import { WebSocketServer } from "ws";
import { store } from "jods";
import { persist, serve } from "jods/live/server";

const list = store({ todos: [] });
persist(list, "list.jsonl"); // before the first page connects

new WebSocketServer({ port: 3000 }).on("connection", socket => serve(list, socket));
```

The page: `sync(list, "ws://localhost:3000")`. An address such as `/live` is on the server that the page comes from.

The server has a store like the page. When it writes `list.todos.push(…)`, everybody sees it.

**Offline** the page works on. What you do there is sent when the connection is back, at the latest 8 seconds after the server is. With `persist()`, that is also true after a reload.

`sync()` gives back what you need to show it. Read both in `render()`:

```js
class OnlineSign extends JodsElement {
  render() {
    return html`${server.open ? "Online" : "Offline"}${server.waiting ? `, ${server.waiting} not sent yet` : ""}`;
  }
}
```

`server()` ends it. When the network goes away without a word, `server.open` notices within 30 seconds.

**Did your app save as JSON under the same key before?** `jods/live` does not read that by itself. [These lines](https://jods.run/upgrading.md#saved-data) take it over once.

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
| Delete a row, and undo a change in it | The change stays in the row that is gone. Undo goes on to what can be seen |
| Add a tag each, to a list of texts | Both tags |

"Later" is about when it was written, not when it arrived: a phone that was offline sends its changes with their time. The clock of the server counts, so a device with a wrong clock changes nothing about that.

## Rules for shared data {#rules}

1. **Every row has an `id` that nobody else can make:** `crypto.randomUUID()`. Not `length + 1`. Browsers have it with `https` and on `localhost`. To try a phone at `http://192.168.1.5`, use `Math.random().toString(36).slice(2)`.
2. **Do not count with `total++`.** Two people who do it at once count one. Give each vote a row or a name in a list, and count those with `computed()`.
3. **A card that moves between columns:** one list, and a field `column`. Not a list for each column.
4. **What only this page needs is in another store:** a filter, the row that is open. Of that row keep the `id`.

## Who may see and do what {#who-may}

Whoever connects gets all of the store, also what was changed or deleted since the server started. So use one store for each room, and find out who it is before you call `serve()`:

```js
const rooms = new Map();
const room = name => {
  if (!rooms.has(name)) {
    const board = store({ tasks: [] });
    persist(board, `${name}.jsonl`);
    rooms.set(name, board);
  }
  return rooms.get(name);
};

new WebSocketServer({ port: 3000 }).on("connection", (socket, request) => {
  const user = whoIs(request); // yours: read the cookie
  if (!user) return socket.close();
  serve(room(user.team), socket, {
    canWrite: (path, value) => user.isAdmin || path[0] === "tasks",
  });
});
```

`canWrite` hears of each change. A row stands in `path` with its `id`: `["tasks", "x7", "title"]`. What is deleted has the value `undefined`, and a row that is new or moved is there as a whole. If it says no, the change goes back on the page that made it, and nobody else sees it. It has to answer at once: a Promise or an error counts as no.

**Say what is allowed, not what is forbidden.** `path[2] !== "locked"` does not protect that field: somebody can also send the whole row, and then `path` ends at its `id`.

```js
canWrite: path => path[0] === "tasks" && path[2] === "done" // may tick, nothing else
```

## Where the server runs {#where-it-runs}

The server keeps the store in its memory and in a file. So it has to be one program that stays on. A service that starts your code anew for each request cannot do that.

- **Node, Bun and Deno** run the server above as it stands. One small server is enough for a few hundred people in one room, or for a thousand rooms.
- **A new version** may start while the old one still runs. Nothing is lost: the old one ends at its next change, and its pages come to the new one. But two servers that both stay on cannot share a file.
- **If the file cannot be written,** for example because the disk is full, the server ends with an error, and no page hears that its change has arrived. So let something start it again: systemd, pm2, Docker or your host.
- **Many hosts give each new version an empty disk.** Put the file on one that stays, often called a volume.
- Stop the server before you change the file by hand.

Bun and Deno have WebSockets of their own, so they need no `ws`. In Bun:

```js
Bun.serve({
  port: 3000,
  fetch: (request, server) => (server.upgrade(request, { data: new EventTarget() }) ? undefined : new Response("A WebSocket, please", { status: 400 })),
  websocket: {
    closeOnBackpressureLimit: true, // a page that has stopped comes again later
    open(socket) {
      socket.data.send = text => socket.send(text);
      socket.data.close = () => socket.close();
      serve(list, socket.data);
    },
    message: (socket, data) => socket.data.dispatchEvent(new MessageEvent("message", { data })),
    close: socket => socket.data.dispatchEvent(new Event("close")),
  },
});
```

In Deno:

```js
Deno.serve({ port: 3000 }, request => {
  const { socket, response } = Deno.upgradeWebSocket(request);
  serve(list, socket);
  return response;
});
```

**Cloudflare** has no files. There a room is a Durable Object, and its small database keeps the store:

```js
const inDatabase = sql => {
  sql.exec("CREATE TABLE IF NOT EXISTS lines (data TEXT)");
  let hear, lines = 0;
  return {
    postMessage(data) {
      if (data.slice(0, 20).includes('"all":1,')) sql.exec("DELETE FROM lines"), (lines = 0); // this one has everything
      sql.exec("INSERT INTO lines VALUES (?)", data);
      if (++lines > 5000) hear({ data: '{"hi":1}' }); // asks for everything in one line
    },
    addEventListener(type, fn) {
      if (type !== "message") return;
      hear = fn;
      sql.exec("SELECT data FROM lines ORDER BY rowid").toArray().forEach(fn);
    },
  };
};

export class Room {
  constructor({ storage }) {
    this.list = store({ todos: [] });
    persist(this.list, inDatabase(storage.sql));
  }
  fetch() {
    const { 0: page, 1: socket } = new WebSocketPair();
    socket.accept();
    serve(this.list, socket);
    return new Response(null, { status: 101, webSocket: page });
  }
}
```

## What it is not for {#limits}

- **Large data.** It is for a board, a list, a form for a team: up to about 1 MB. Each page gets all of it.
- **Tabs that all write many times a second,** each with a timer. `jods/live` keeps the exact order.
- **One text that two people write together.** Use [Yjs](https://jods.run/guides/yjs-crdt.md) for that.
- **Opening the page itself without a connection.** That needs a service worker.
- **Being away for more than 30 days.** When the server starts, it forgets what was deleted longer ago than that. A tab that slept for longer can bring it back.
