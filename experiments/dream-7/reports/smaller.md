# Smaller and faster jods: everything that was measured on 28 December 2026

The short version is in the issue. This page is for whoever builds it, or wants to try an idea again.
Sizes: gzip bytes, bundled from the source for production (`scripts/trial/weigh.mjs`).

**Where things stand:** #626, #628 and #629 are merged into `next`. Steps 1 to 4 are commits on [`claude/seven-trial`](https://github.com/clamstew/jods/compare/next...claude/seven-trial).

## 1. Sizes

"This morning" is `next` at `92ef9e174`, before #626. "Now" is `59452d003`, with #626, #628 and #629.

| | 5.2.1 (npm) | `next` this morning | `next` now | step 1: undo | step 2: one way to listen | step 3: one clock | step 4: small sync |
|---|---:|---:|---:|---:|---:|---:|---:|
| `{ store }` | 3,482 | 2,916 | 2,924 | 2,942 | 2,543 | 1,676 | 1,676 |
| all of `jods` | 5,179 | 4,227 | 4,236 | 4,253 | 4,165 | 3,008 | 3,008 |
| `jods/element` | 3,101 | 2,578 | 2,460 | 2,460 | 2,196 | 1,935 | 1,935 |
| `jods/html` | 3,694 | 3,694 | 3,100 | 3,100 | 3,100 | 3,100 | 3,100 |
| **a page:** store, element, html | 8,456 | 7,876 | 7,217 | 7,233 | 6,857 | 5,688 | 5,688 |
| a page that saves (`persist/local`) | 9,501 | 8,931 | 8,270 | 8,288 | 7,999 | 6,695 | 6,695 |
| a page that saves and syncs | 14,138 | 12,967 | 12,319 | 12,330 | 12,026 | 10,713 | 9,374 |
| store + undo | 6,998 | 6,042 | 6,051 | 3,879 | 3,486 | 2,562 | 2,562 |
| store + `useJods()` | 3,692 | 3,127 | 3,136 | 3,147 | 2,759 | 1,931 | 1,931 |
| store + session | 4,122 | 3,562 | 3,572 | 3,586 | 3,549 | 2,498 | 2,498 |
| store + sync | 8,261 | 7,040 | 7,049 | 7,060 | 6,966 | 5,950 | 4,662 |
| store + stream | 5,707 | 5,143 | 5,152 | 5,168 | 4,773 | 3,804 | 3,804 |
| **a big app:** page, computed, json, undo, saving, sync, batch | 17,631 | 16,383 | 15,745 | 13,744 | 13,425 | 11,971 | 10,620 |
| the same, saved with `saved()` (step 4) | | | | | | | 10,025 |

In step 2 some entries look bigger when they are weighed alone (`persist/session` 798 → 1,637). They import `subscribe` from the core then, which an app has anyway. With a store they are smaller. The limits in `.size-limit.json` would have to be measured with a store.

Code of jods itself, lines without comments and empty lines:

| | core | element | html, list | undo | all four |
|---|---:|---:|---:|---:|---:|
| `next` this morning | 915 | 549 | 506 | 579 | 2,549 |
| `next` now | 915 | 501 | 455 | 579 | 2,450 |
| step 1 | 918 | 501 | 455 | 233 | 2,107 |
| step 2 | 908 | 458 | 453 | 233 | 2,052 |
| step 3 | 667 | 408 | 453 | 233 | 1,761 |

`jods/sync` comes on top: 843 lines today, 218 in step 4. `saved()` has 35, `persist/local` 157.

JavaScript of real apps, unchanged source: the ten apps of `bench/agents` together 100,033 → 93,485 (step 1) → 89,847 (step 2) → 78,204 (step 3). Three larger ones (packing list, orders, timers) 33,465 → 29,390 → 28,463 → 24,286. (Measured before the last repair in `jods/html`, which costs each app about 20 B.)

## 2. Speed

The page of `bench/page`, Chrome, ms, middle of 9 rounds, all versions in one run in changing order. Memory: JavaScript memory after 1,000 rows.

| 1,000 rows | create | edit one | every tenth | select | swap | reverse | remove | add 1,000 | memory |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `next` | 28.3 | 3.0 | 11.9 | 1.0 | 3.6 | 30.6 | 3.7 | 46.3 | 809 kB |
| step 1 | 28.2 | 2.9 | 14.1* | 1.0 | 3.7 | 30.0 | 3.5 | 45.7 | 794 kB |
| step 2 | 28.4 | 2.8 | 15.6* | 1.0 | 4.2 | 32.3 | 3.5 | 45.9 | 791 kB |
| step 3 | 28.0 | 2.8 | 12.1 | 0.8 | 3.4 | 29.6 | 3.4 | 40.2 | 607 kB |
| Preact | 30.4 | 3.5 | 13.0 | 2.0 | 4.1 | 28.7 | 3.9 | 40.8 | 1,306 kB |

\* This value jumps. In a second run of 11 rounds: `next` 11.7, step 1 11.7, step 2 11.4.

| 10,000 rows | create | edit one | every tenth | select | swap | remove |
|---|---:|---:|---:|---:|---:|---:|
| `next` | 63.0 | 11.7 | 13.9 | 7.2 | 13.8 | 12.7 |
| step 1 | 54.0 | 10.6 | 12.3 | 7.8 | 10.4 | 10.8 |
| step 2 | 52.4 | 10.3 | 12.8 | 7.8 | 10.4 | 10.8 |
| step 3 | 59.1 | 7.8 | 9.6 | 6.5 | 7.4 | 8.9 |
| Preact | 63.4 | 19.0 | 17.5 | 18.9 | 19.0 | 19.2 |

Undo, µs:

| | `next` | step 1 | step 3 |
|---|---:|---:|---:|
| one row changes, 100 rows | 84 | 18 | 17 |
| one row changes, 1,000 rows | 399 | 9 | 11 |
| one row changes, 10,000 rows | 3,819 | 12 | 15 |
| `push()`, 10,000 rows | 3,879 | 125 | 133 |
| `undo()` or `redo()`, 1,000 rows | 553 | 428 | 439 |
| `undo()` or `redo()`, 10,000 rows | 5,964 | 7,632 | 7,715 |

**What a write costs,** in µs, until everybody who listens has heard of it (`scripts/trial/writes.mjs`). "Own turn": each write is a click or a message of its own. "Loop": all writes in one turn.

| | own turn: `next` | one clock | loop: `next` | `next` in `batch()` | one clock |
|---|---:|---:|---:|---:|---:|
| nobody listens | 0.2 | 0.6 | 0.2 | 0.2 | 0.1 |
| one listens to the key | 0.5 | 0.6 | 0.5 | 0.2 | 0.1 |
| 1,000 listen to the key | 195 | 225 | 188 | 1.1 | 1.0 |
| 1,000 listen to a row each | **1.2** | **156** | 1.2 | 1.2 | 0.9 |
| one listens to 1,000 rows | 204 | 228 | 207 | 1.1 | 0.7 |
| a key beside, one listens to 1,000 rows | **0.5** | **14** | 0.5 | 0.2 | 0.1 |
| computed value over 1,000 rows | 208 | 219 | 206 | 1.1 | 0.7 |
| undo, 1,000 rows | 233 | 3 (step 1: 2) | 236 | 1.6 | 1.6 |

So **one clock is not faster at a single write.** It asks everybody who listens to that store, so many separate listeners cost it something with every turn: 0.16 ms for 1,000. What it gives is the speed of `batch()` without anybody having to think of `batch()`. The gain on the page above comes from elsewhere, probably because a component that reads 10,000 rows does not have to sign up at 10,000 objects.

(My first version of this table said one clock is up to 1,000 times faster. It had left out the call of the listeners, because that comes later.)

**Live data:** 1,000 rows on the page, each message changes one, most messages in a second:

| | `next` | one clock |
|---|---:|---:|
| as it is, each message draws | 1,429 | 2,105 |
| `update()` waits for the next frame, 4 lines from [our own docs](https://github.com/clamstew/jods/blob/main/docs/docs/guides/web-components-reference.md#requestanimationframe-scheduling) | 80,237 | 31,096 |

Nobody needs a new core for that. Since #631 the recipe stands in the guide about speed, and in the MCP server.

Also slower with one clock: 2,000 subscribers on one store (0.3 ms per turn). One subscriber that reads 10,000 rows (0.17 ms). A single index write in a list of 10,000 numbers with undo (5 times as long, it copies the list).

## 3. Step 1: undo keeps only what changed

A step is a `Map`: each object that was written → what it held before. `undo()` puts it back and keeps what was there for `redo()`.

- **One turn of the code is one step.** A click handler that writes three fields is one click on Undo, without `batch()`. Today it is three. After an `await` a new step begins.
- `undo()`, `redo()`, `canUndo`, `canRedo`, `travelTo()`, `currentIndex`, `flush()`, `clear()`, `destroy()`, `maxEntries`, `throttleMs` and `active` stay.
- `entries`, `getEntries()`, `getCurrentIndex()` and `debug` go. There are no whole states any more that could be listed.
- A `Date` or another class instance that is changed in place (`trip.start.setMonth(5)`) is not put back. Today it is. One that is replaced is put back in both.

The earlier trial (`claude/undo-trial`) kept `entries`. That saves about 750 B and not 2,172, because `entries` needs whole states.

What a pull request needs: about 165 tests of `history` are about `entries`, exact numbers of steps, or helper files that return prepared answers (`src/history/test-adapter.ts`, `src/test/historyTestUtils.ts`), docs `api-reference.md`, `time-travel-debugging.md`, `faq.md`, `upgrading.md`, `tutorials/llm-portal.md`, `guides/performance-best-practices.md` with the translations, `examples/history-example.ts`, `packages/mcp/src/examples.ts`, `AGENTS.d.ts`.

## 4. Step 2: one way to listen, one way to get plain data

| gone | instead | where it is used now |
|---|---|---|
| `store.subscribe(fn)` | `onUpdate(store, fn)` | 3 bench apps or examples, 8 places in the docs |
| `store.getState()` | `json(store)` | 2, and 6 in the docs |
| `store = …` and `stores = […]` in an element. Only needed for stores of other libraries, or when `render()` reads nothing at first | subscribe in `onconnect()`, call `this.update()` | 0, and 1 in the docs |
| `static hydrate`, own hydration without `jods/html` | import `jods/html/hydrate`, then every element takes over the HTML of the server | 0, and 7 in the docs |

**In jods itself** six files used the two methods too: `useJods()` for React and for Preact, `jods/persist`, and three development builds. I had missed that, so React, Preact and `jods/persist` did not work on the branch from step 2 on, until December 28 (`c4b08e649`). `useJods()` is now the one of #637: it gives the cached copy `json(store)`, and is also right with the React Compiler.

`JSON.stringify(store)` keeps working and leaves out computed values. I had removed that rule by mistake at first. The ten apps did not notice, but saving a store with 10,000 rows took 13 times as long, and wrote computed values into the storage.

## 5. Step 3: one clock

**How it works.** There is one counter for the whole page. A write sets the counter + 1 at the key: `node.k[key] = ++gen`. A read is written down as `[object, key, counter now]`. "Did something change that I read?" means: does one of the keys have a higher number than the one I noted? After the code that writes, one microtask asks everybody who listens to a store that was written: first subscribers, then elements, then undo.

No object has a list of its listeners, so there is nothing to add, remove or keep in order. That is where the bytes, the memory and most of the time go today.

**What an app notices:**

1. A subscriber runs once, after the code that writes, not inside each write. `await null` is enough to wait for it.
2. Reading is always current, also computed values. Only being called comes later. What a *subscriber* writes is there after it ran: code that writes and in the next line reads what a subscriber made of it gets the old value. A computed value is the right tool there.
3. `batch()` is not needed any more.
4. An error in a subscriber is reported. It does not reach the line that wrote.
5. A list counts as a whole: who read one row or `length` runs when any place of the list changes. Objects inside do not count.
6. A store inside a store: who listens to the outer one, saves it or has undo on it, does not hear of writes in the inner one, and a computed value over `json(outer)` keeps the old value. 0 of 32 public apps and examples have such a thing. It needs an error in development, or about 240 bytes.
7. A subscriber that changes what it reads runs up to three times at the start. Two that answer each other stop after 99 rounds.
8. A subscriber that reads nothing, for example because of `if (paused) return`, hears of everything in the stores it read before. And who read a key that was changed and changed back runs once more.
9. `onUpdate()` with something that is not a store throws an error that nobody understands. It needs a message.

Vue 3.5, Svelte 5, Lit 3 and Solid 2 also tell later, in a microtask. Our ledger had said no to it (`#177`, `#281`, `#305`), with one condition that would change our mind: reads are current, only the calls wait, and there is a list of what breaks. This is that version.

**What was checked:**

| | |
|---|---|
| Ten apps of `bench/agents`, not one line changed | 172 of 172 |
| Packing list, orders, timers in Chrome | 51 of 51 |
| Browser tests of the repo (one page uses `onUpdate()` instead of `subscribe()`) | 12 of 12 |
| Random programs with subscribers, computed values, elements, getters, stops, errors | 24,083, two different: a subscriber that changes what it reads runs twice for one change and then waits for the next one. The checker wants more, but 5.2.1 and `next` do the same |
| Readers that read nothing or throw for a while | 18,325, 0 wrong. `next`: 20 of 11,144, see `#629` |
| Elements against today's, side by side in Chrome: props, attributes, late definition, server HTML | 1,200 programs. 34 differ with server HTML (`onconnect()` comes before the first drawing), 15 in an own `set`: attributes go through it now |
| Undo against a list of JSON texts | 144,304 programs, 1.7 million turns, 0 wrong |
| Unit tests of today, unchanged, with a pause after each statement (`each-statement.mjs`). It gives `subscribe()` and `getState()` back to the stores, so it does not show who in jods still uses them | 2,573 pass, 352 fail |
| The 52 tests for React and Preact, without that help, after the repair | 48 pass. Three call the removed methods themselves, one waits 100 ms for a delay of 100 ms |

The 352: 78 want the error of a subscriber in the line that wrote. About 130 are undo tests of step 1. About 60 are stores of other libraries, `static hydrate` and the old way elements and templates talk to each other. The rest look at `batch()`, at how often something is drawn, at a store inside a store, or right after a write.

**What this found.** The apps were fine from the start, the new core was not. All of these are repaired, and none showed up in an app:
- A subscriber that read nothing once forgot its other stores.
- Computed values that read each other in a circle through `json(store)` kept an old value.
- After an error in `render()` an element could stay behind.
- `JSON.stringify(store)` wrote computed values.
- An element with its own `update()` was drawn at once. So the recipe for live data did nothing. A test in `docs/` had shown it, and I had counted it with the expected ones. **Look at each failing test, do not count them.**
- A property that was set before the class was loaded lost against the attribute.
- `jods/sync` lost a change that was made in the same turn in which a message came in (13% of the random programs for it).

**Not checked:** two builds of jods on one page, two undo histories on one store, Firefox and Safari, a large app of somebody else.

## 6. Step 4: a small sync that always agrees

It is `jods/live` on the branch, and would take the place of `jods/sync` in 7.0. The call is the same: `sync(socket, store)`. **It has 2.7 kB of its own instead of 4.0 (4.7 with `protect()`), and all sides always end with the same data.**

**How it works.** Today a message says "place 5 of this list is now that". If the two lists are not the same at that moment, it changes the wrong row. Here every change has a number, a writer, and the *id* of the row:

```js
[1798462800123, "k3f9", ["tasks", [7], "done"], true]
```

A new number is higher than all that this side has seen. The data is what comes out when all changes are made in the order of their numbers. So it does not matter in which order messages arrive, or whether one comes twice. If two sides change the same place, the later change stays on both. Only the last change of each place is kept. When a connection opens, both sides send what they have.

**Everything that carries or keeps data is a link:** a WebSocket, a `BroadcastChannel`, a file, `localStorage`. This is the server, with several people, restarts and everything:

```js
const board = store({ tasks: [] });
sync(file, board, { source: true }); // file: 6 lines, scripts/trial/sync-server.mjs
new WebSocketServer({ server }).on("connection", (socket) => sync(socket, board));
```

And the page. It works offline, connects again, follows other tabs, and keeps what was not sent when the tab is closed:

```js
const board = store({ tasks: [] });
addEventListener("pagehide", sync(saved("board"), board)); // localStorage
const connect = () => {
  const socket = new WebSocket(url), stop = sync(socket, board);
  socket.onclose = () => (stop(), setTimeout(connect, 300));
};
connect();
```

**What goes away.** `sync()` and `protect()` have 23 options today. Four are left: `throttleMs`, `source`, `check` and `onError`. Uses in the docs / in examples and the MCP server:

| gone | instead | uses |
|---|---|---:|
| `autoReconnect`, `maxReconnectAttempts`, `reconnectDelay`, `createSyncStatusTracker` | the line with `onclose` above | 0 / 0 |
| `batchUpdates`, `batchTimeWindow`, `maxMessageSize`, `prefix` | `throttleMs`; messages are small | 0 / 0 |
| `mapToPatch`, `mapFromPatch`, `onDiffSend`, `onPatchReceive`, `sanitize` | `check(path, value, incoming)` | 0 / 0 |
| `receiveOnly`, `validateSchema`, `filter`, `protect()` with `allowKeys`, `allowPaths`, `sensitiveKeys` | `check` | 7 / 2 |
| `onConnectionStatusChange` | the events of the socket | 1 / 0 |
| `syncWithBroadcastChannel()` | `sync(new BroadcastChannel(name), store)` | 3 / 1 |
| `patch()` | | 2 / 0 |

`check` is asked for everything that goes out or comes in, also for all that is *inside* a new row. What it refuses is left out:

```js
sync(socket, board, { check: (path, value, incoming) => !path.includes("password") });
```

My first version asked only for the row as a whole, so a password in a new row went out. Whoever builds this should keep the test for it.

**What was checked:**

| | |
|---|---|
| Random programs: 2 or 3 sides without a server, up to 5 pages with one, or tabs. Rows added, removed, moved, removed and put back. Messages late, twice, in any order. Connections that break, pages that close, a server that dies at any moment | more than 400,000, 0 wrong. 38,309 of them with the final version. Mistakes that I put in on purpose were found |
| The same with a key that `check` refuses, and with spoiled messages in between | the key was never sent, and all sides still end the same |
| Chrome pages, WebSockets, and a server that is killed again and again (`SIGKILL`) | 11 runs, about 140 kills. All pages, the server and its file end the same, no change lost |
| Real tabs on one `localStorage` | 3 runs, 52 tabs closed and opened, nothing lost |

**Today's `jods/sync` in the same programs:**

| | today | step 4 |
|---|---:|---:|
| Each side writes its own keys, messages in order | 0% differ | 0% |
| Each side writes its own keys, connections break | 59% | 0% |
| All write everywhere | 20% | 0% |
| All write everywhere, connections break | 62% | 0% |

To be fair: our docs ask for one writer per key, and to load the state again after a break. The programs keep to the first rule in lines 1 and 2, and never load again. But that is easy to miss, and each app has to write it itself.

**What a change costs.** 1,000 rows, microseconds to send / to take in, and bytes of the message:

| | today | step 4 |
|---|---:|---:|
| one row changes | 256 / 251, 145 B | 420 / 144, 69 B |
| 100 rows change | 506 / 474, 4,158 B | 1,070 / 765, 5,644 B |
| a new row on top | 2,891 / 3,097, 117,188 B | 544 / 828, 111 B |
| a row is removed | 1,504 / 1,622, 55,029 B | 420 / 168, 53 B |
| the last row goes to the top | 2,866 / 2,924, 113,544 B | 800 / 673, 60 B |

Changes in place take longer to send, moves are much cheaper. Today's messages for the last three grow with the list. Above 1 MB, for example when the first of 5,000 rows is removed, they are dropped, and only `onError` hears of it. #633 takes that limit away for 5.x. A server that takes only smaller messages still loses them. With step 4, removing one of 5,000 rows is a message of 52 bytes.

**What it does not do:**

1. It keeps the last change of every place, deleted ones too, and sends all of them when a connection opens. In a store that lives for months this grows. The numbers are times, so old ones could be folded. Not built.
2. Of two changes to one text the later one stays, whole. For writing together in one text, Yjs is still the right tool.
3. A row that somebody removes stays removed, also when somebody else changes it at the same time.
4. A clock that is ahead wins until the others have heard of it. Numbers more than a day ahead are refused.
5. `check` sees one change, not the whole state, and says yes or no. A change that is refused stays on the page that made it.
6. Somebody has to say where the first state comes from (`source: true`), or all sides start with the same one.
7. What the server itself changes in the last 0.1 s before it dies is gone.
8. A subscriber that writes in answer to a change from outside sends that. Two sides could answer each other for ever.
9. `saved()` knows no versions and no `migrate`. So it is an idea for `persist/local`, not a replacement yet.
10. The order of the keys in an object can differ.
11. It does not talk to `jods/sync` of 5.x or 6.0. A server and its pages have to change together.

## 7. What each feature costs

One feature cut out of `next` each time, page bytes saved. "Apps": how many of 32 public apps and examples use it. These were written for tests and docs, so a 0 is a question, not an answer.

| | page | apps |
|---|---:|---:|
| Rows with a key | 523 | 13 |
| Attributes become props | 307 | 2 |
| `computed()` | 261 | 21 |
| A store inside a store | 237 | 0 |
| Move as few rows as possible | 178 | 13 |
| A key on an element further inside | 178 | 0 |
| svg and math in templates | 175 | 0 |
| The caret stays when `.value` changes | 166 | 13 |
| `static shadow` with `styles` | 147 | 1 |
| Own hydration of an element | 127 | 0 |
| `class="a ${b}"` | 124 | 1 |
| Special rules for `value=`, `checked`, `selected` | 123 | 1 |
| DOM nodes in a template | 91 | 0 |
| Stores of other libraries | 79 | 0 |
| A form without `action` does not reload | 76 | 12 |
| `render()` returns nodes, lists or nothing | 72 | 11 |
| `this.signal` | 62 | 1 |
| Getters in the first state | 61 | 0 |

Leaving out all that no app uses saves 14%. Bytes do not add up, gzip shares text. #628 has changed the prices of the templates: caret 177, key further inside 113, `value=` 109, svg 101, nodes 66 (in `jods/html`).

## 8. What did not work

So that nobody has to try it again:

| idea | result |
|---|---|
| Shorter names inside, `mangleProps` for more names | 0 to 5 B after gzip |
| Build for es2022 | −64 B, and older Safari is out |
| One function per kind of template part | −43 B, slower |
| One fragment for all new rows | 9 to 17% slower |
| `importNode()` instead of `cloneNode()` | 18% slower |
| Move rows without looking for the longest part that can stay | −15 B, and 16.5 ms instead of 0.4 |
| Shorter marks in templates (`</…>`) | −13 B, happy-dom shows nothing |
| Build step for templates | saves 869 B once, needs a tool in every app |
| One clock below today's API, nothing else changed | only 3 to 5% smaller. The gain comes from asking later |
| Exact lists with one clock (each place counts) | +177 B for 1 to 1.5 ms at 10,000 rows |
| `toJSON` as a hidden property | −8 B, and `Reflect.ownKeys(store)` shows it |
| Small sync: give changes that nobody has confirmed a new number | rows moved without reason, a lot of code |
| Small sync: an option for the time when a server saved its state | not needed when the file is a link like all others |
| `jods/lazy`: load the file of an element when its tag shows up the first time | works, but it is a recipe and not a part of jods. See below |

**Loading pages when they are needed.** I had written here that this saves more in a big app than anything else, without measuring. Tried with one app of three small pages (packing list, orders, timers), on `next`: everything at once 14.8 kB. With the packing list first 13.8 kB, with the orders first 10.1 kB. All three pages together cost 3.2 kB more, because small files compress worse. So it is worth it only when the pages that nobody opened are large. It needs no change in jods, only ten lines in the app:

```js
const files = { "order-page": () => import("./orders.js"), "kitchen-timers": () => import("./timers.js") };
const look = (node) => {
  for (const tag in files) {
    if (!node.matches?.(tag) && !node.querySelector?.(tag)) continue;
    files[tag]();
    delete files[tag];
  }
};
new MutationObserver((changes) => changes.forEach((c) => c.addedNodes.forEach(look))).observe(document, { childList: true, subtree: true });
look(document);
```

It looks only at new nodes. Asking the whole page after each change takes 8.6 ms with 10,000 rows and 20 tags. It does not look into a shadow root.

## 9. Not built yet

- **svg as an import** (about 101 B), a shorter rule for the caret (about 100 B).
- `content-visibility: auto` in the docs for long lists: 10,000 long rows appear in 192 ms instead of 365, but one change takes 77 ms instead of 37. So only for lists that are mostly read.
- **One record of changes for undo, saving and sync** (the idea of #303). Step 1 and step 4 each write down what changed.
- Fold old changes in the small sync, see point 1 there.
- One frame per drawing in one word, instead of the four lines of the recipe.

## Try it

```bash
git fetch origin claude/seven-trial && git checkout claude/seven-trial && pnpm install && pnpm build
node scripts/trial/weigh.mjs            # sizes
node scripts/trial/readers.mjs dist 20  # does everybody hear of what they read?
node scripts/trial/pause.mjs dist 20    # also after a pause?
node scripts/trial/undo.mjs dist 20     # undo against a list of JSON texts
node scripts/trial/writes.mjs .         # what a write costs, until everybody heard of it (two minutes)
node scripts/trial/sync.mjs dist 20     # do all sides end the same? SYNC=sync in front: today's jods/sync
node scripts/trial/sync-real.mjs        # Chrome pages, and a server that is killed again and again
node scripts/trial/sync-server.mjs      # a list to try by hand, http://localhost:8080
```

The first five also take the folder of another build or checkout, so `next` and the trial can be compared.
