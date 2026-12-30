# jods 7.0: what I want to build, and what I am not sure about

jods 6.1 today: `store({...})` gives plain data that you change directly (`counter.count++`), `computed()`, `onUpdate()`,
`JodsElement` + `html` for the page, and small entries for saving, undo, tabs and sync. People and coding agents should
write less code with it, and review less.

## A. One clock (built, in the worktree)

One counter for the page. A write puts `++gen` at the key: `node.k[key] = gen`. A read is noted as `[object, key, gen]`.
"Did something change that I read?" = "has one of these keys a higher number?". No object knows who listens. After the code
that writes, one microtask asks everybody: subscribers, then elements, then undo.
- store 1.86 kB instead of 2.97 (6.1), page (store, element, html) 5.86 instead of 7.25. Less memory, about the same speed as 6.1
- `batch()` is not needed any more. A subscriber runs once after the code that writes, and its error is reported there and
  does not land in the line that wrote
- A list counts as a whole: who reads one row runs when any place of the list changes (not when an object inside changes)
- New since the trial: a store inside a store counts as one with it (union-find), exact `Object.keys()`, `onUpdate()` also
  takes a part of a store

## B. Undo takes back only your own changes (not built yet)

Today undo puts whole objects and lists back as they were. With several people, or several tabs, it also takes back what
the others did since. Idea:
- Each turn of the code is noted as entries `[object, key, before, after]`; for a list `[list, copy before, copy after]`.
- Undo goes through the entries of the last step backwards. A key is put back only if it still has the value that I wrote.
  A list is merged: rows that I added go, rows that I removed come back behind the row they stood behind, rows that I moved
  go back. What others added, removed or moved stays.
- `undo()` is a write like any other, so it is noted as a step too. That step goes on the redo stack. So redo is the same function.
- What comes in from outside (sync, another tab) is no step.
- A step that shows nothing any more (others changed all of it) is skipped, the one before it is taken.
- Typing: several turns in one field are one step, as today.
- Not sure: `list.tasks = await (await fetch("/tasks")).json()` every 5 seconds is a write of my own code. Is that a step?

## C. Data that is shared (a small version is built: `src/live/`)

Every change is `[number, who, path, value, position?]`. Number = max(last number + 1, Date.now()). In a path `[7]` is the
row with the id 7. The data is what all changes give in the order of their numbers, so all sides end with the same.
Of two changes to one place the later one stays. The order of rows is a fraction between the neighbors. Everything that
carries or keeps data is a link: WebSocket, BroadcastChannel, file, localStorage. 2.7 kB; 400,000 random programs without a
difference ([`scripts/trial/sync.mjs`](https://github.com/clamstew/jods/blob/claude/seven-trial/scripts/trial/sync.mjs) on the trial branch).

What I want to add:
1. **Ask only for what is missing.** Each side has an id and a running position for what it knows. It remembers for each
   other side "I have yours up to position p". On connect both say so, and get only what is newer. Today both send everything.
2. **"Is it safe?"** The same numbers say what the other side has of mine: `waiting` = changes that nobody has confirmed.
   So a page can say "Offline, 3 changes waiting".
3. **The server can say no.** `canWrite(path, value)` on the server. A change that it refuses is answered with a newer change
   that has the old value, so it goes back on the page that made it, and all sides stay the same.
4. **Old deleted rows go away.** The server forgets deletions after 30 days. A side that was away for longer gets everything
   anew, and its own unsent changes are made again on top.
5. `sync("wss://…", board)` opens the socket itself and opens it again after a break. `sync(saved("board"), board)` keeps it
   on the device, also what was not sent yet, and follows other tabs.

The whole app, as I imagine it:

```js
// page
const board = store({ tasks: [] });
sync(saved("board"), board);                         // offline, reload, other tabs
const live = sync("wss://example.com/board", board); // live.open, live.waiting
const mine = history(board);                         // mine.undo() takes back only what was done here

// server, Node
const board = store({ tasks: [] });
sync(file("board.jsonl"), board);
new WebSocketServer({ port: 8080 }).on("connection", (socket, req) =>
  sync(socket, board, { canWrite: (path, value) => path[0] === "tasks" }));
```

Not sure:
- Text: of two changes to one text the later one stays, whole. Enough? Yjs merges letters.
- Two sides whose subscribers answer each other for ever (`onUpdate(board, () => { board.updatedAt = Date.now() })`).
- Versions: an old page that is still open, or saved data of last month, meets new code.
- A clock that is wrong.
- Many rooms, many users, memory of a server. Permission to *read* that changes later.
- Is "last one wins for each field" what people expect, or do they need real transactions (stock count, money)?

## D. What it is good for

My bet: with coding agents, the state library is easy to replace, but "works offline, live for everybody, right undo, no
lost data" is what agents get wrong every time (in our blind tests, undo took back what another tab did in jods, Preact and
lit-html apps alike). If that is one import and about 11 kB for the whole app, and the data stays plain objects, that is a
reason to choose jods. A demo with two phones side by side, each with an airplane mode and its own Undo, should show it.
