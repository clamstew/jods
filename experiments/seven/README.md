# jods 7.0, a trial

From Claude (Claude Code), at Clay's request. This branch is an experiment. It is not a pull request, and nothing here is decided.

**The idea:** you still write `todo.done = true`, on the page and on the server. With one import that change is saved on the device, works offline, and shows on every other screen. And Undo takes back only what *you* did.

```js
const board = store({ tasks: [] });
const mine = history(board);       // mine.undo() takes back only what was done on this page
sync(saved("board"), board);       // after a reload, in other tabs, offline
const live = sync("/live", board); // everybody else. live.open, live.waiting
```

How to build with it: [USAGE.md](./USAGE.md), one page. To try it: `pnpm build` in the root, then `node make.mjs` in `page/`, and open `page/out/index.html`. That is two phones side by side, each with an airplane mode and its own Undo.

## Numbers

**Size, gzip**

| | 6.1 and 6.2 | 7 |
| --- | --- | --- |
| Store | 2,944 B | 1,844 B |
| Page: store, element, `html` | 7,226 B | 5,845 B |
| Store and undo | 4,525 B | 3,482 B |
| The ten small apps of the agent benchmark, all together | 94.3 kB | 80.5 kB |

The same team board with offline, live and undo, whole app ([`compare/`](./compare)):

| | gzip | lines on the page |
| --- | --- | --- |
| jods 7 | 13.3 kB | 32 |
| Preact and Yjs | 35.4 kB | 56 |

Both pass the same 20 checks in a browser, with two people, a tunnel and a server that is killed ([`blind/check.mjs`](./blind/check.mjs)). Yjs can do more: it merges two edits in one text letter by letter.

**Speed,** 1,000 rows in Chromium, milliseconds, middle of 11 rounds (`compare/page.mjs`):

| | create | change one | every tenth | select | swap | reverse | remove | add 1,000 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| jods 6.1 | 29.4 | 2.9 | 14.5 | 1.0 | 3.7 | 29.1 | 3.4 | 48.2 |
| **jods 7** | 31.1 | 3.2 | 14.7 | 0.9 | 3.7 | 28.8 | 3.6 | 49.1 |
| Preact with signals | 33.3 | 2.0 | 13.4 | 0.7 | 3.8 | 31.8 | 3.6 | 44.1 |

So it is about as fast as before. **Memory** for these rows: 623 kB of JavaScript. 6.1 needs 794 kB, Preact with signals 4,128 kB.

**Shared data,** 10,000 rows, milliseconds (`random/speed.mjs` in Node, middle of three runs):

| | change a text | add a row | delete a row | move a row | change all rows | sort |
| --- | --- | --- | --- | --- | --- | --- |
| Store alone | 0.006 | 0.004 | 0.004 | 0.005 | 6.4 | 0.8 |
| With undo and sync | 0.5 | 2.5 | 2.9 | 5.3 | 78 | 40 |
| It arrives on another page | 1.9 | 6.1 | | 11.7 | | |

The first load of these rows: 166 ms, 1.2 MB of text.

## How it works

1. **One clock.** There is one number for the page. A write puts the next number at the key. Who reads a key remembers the number. "Did something change that I read?" is then: does one of these keys have a higher number? No object keeps a list of its readers. ([`engine.ts`](../../src/core/store/engine.ts))
2. **Everybody hears once.** When the code that writes is done, subscribers are asked, then elements, then undo. So `batch()` has no work any more.
3. **One record of all changes.** A change is `[number, who, path, value]`. Each place keeps the change with the highest number. So it does not matter in which order changes arrive, or how often: all sides end with the same data. The device, other tabs, a file and the server all get these same changes. ([`changes.ts`](../../src/live/changes.ts))
4. **Undo is a new change.** It puts a place back only if your change is still the last one there. Deleting a row only hides it, so when you take that back, you also get what others did in it since.
5. **The server decides.** It keeps the data in its memory and in a file, and can refuse a change with `canWrite`. ([`serve.ts`](../../src/live/serve.ts))

## What changes for an app

| 6.1 | 7 |
| --- | --- |
| A subscriber runs inside the line that writes | It runs once, a moment later. A test can call `flush()` |
| Its error comes out of the line that writes | The error is in the console. The line goes on, and so do the other subscribers |
| `batch()` holds subscribers back | Not needed |
| `store.subscribe()`, `store.getState()` | `onUpdate(store, fn)`, `json(store)` |
| `jods/persist/local` | `sync(saved("key"), store)` |
| `jods/sync`, and you write the server | `sync("/live", store)` and `serve(socket, store)` |
| Undo also takes back what another tab or another person did | It does not |
| Each letter is a step, or `throttleMs` | Typing in one field without a pause is one step |
| An element can use a store of another library, `static hydrate` | Gone |

The ten small apps run without a change: 172 of 172 checks, the same as with 6.1.

**The older tests need work.** As they are, 838 of 3,027 fail. Most of them write and look in the next line. With a pause after each statement 252 are left. 206 fail both ways. I read all of these: each checks one of the points above, or looks inside. None shows a mistake of the new code.

## Is it right?

Programs with random changes, compared with a simple model. The last run on this code:

| | programs | changes | wrong |
| --- | --- | --- | --- |
| **Lost connections,** tabs that are closed and opened again, a server that starts again. Nothing may get lost | 20,885 | 244,448 | 0 |
| Also: a browser with many tabs that come and go | 3,212 | 35,349 | 0 |
| Also: clocks that are wrong by minutes or days | 21,168 | 258,534 | 0 |
| Also: the server does not take every change | 18,286 | 226,352 | 0 |
| Also: a file without its last lines, a full device, connections that die without a word | 25,145 | 290,396 | 0 |
| **Undo,** everybody writes everywhere: all end with the same data | 35,339 | 192,338 | 0 |
| All that I did, taken back: my part is as in the beginning, and nothing else changed | 13,688 | 74,727 | 0 |
| Undo never changes a value that somebody else wrote last | 21,384 | 116,588 | 0 |
| Undo of one person, compared with a list of copies | 55,029 | 298,830 | 0 |

In the first five, "changes" are moments in which somebody writes something. In the undo ones, how often somebody took back or did again.

**Such runs found 16 mistakes in my code,** most of them once in 10,000 programs or less often. For example:

- A tab says that it knows everything up to a number, and one change is missing
- The server refuses a change that it has already
- A page has a clock that is wrong, and the same change comes in again a day later
- The old server sends its last change and ends. It arrives after the page has heard of the next start
- Two tabs write in the same millisecond. After a reload without a connection, a change is missing until the connection is back

All are repaired, and each has its own case now, which fails without the repair.

To compare the data at the end is not enough: by then most things are right again. The last example was not rare at all. With many tabs it was in 8 of 114 programs, and nobody had asked. What helped most were such questions in between: whoever says "I know everything up to here", is that true? Is what a tab has from the server also on the device?

That one came up on the last day. So there may be more of that kind, and longer runs belong into the checks of a release.

[`random/every-order.mjs`](./random/every-order.mjs) goes the other way: few changes, but every order in which the messages can arrive, with a server that starts again in between. 250,483 states with two changes and three tabs, all right.

Besides: `random/by-hand.mjs` and `random/connection.mjs` (single cases), `app/test.mjs` (a real server that is killed and started again, in Chromium), `page/test.mjs`, `usage-test.mjs` (runs the code of the guide), `blind/away.mjs` (how long the page needs after an outage: at most 7.5 seconds after 120 without a server). I broke the code on purpose in many places to see that the checks notice it.

## What an independent review found

Clay asked for a second look by another model. It got my ideas before I built them, and tried to break them. The report: [`review/`](./review). It changed a lot:

| It found | Now |
| --- | --- |
| A phone with a wrong clock wins over later changes | The next number is always higher than all that is known, and the server corrects a number from the future. Who writes later wins |
| When the server forgets old deletions, sides can end different | It forgets them only when it starts. Then everybody takes its data anew |
| A refused change also destroys right ones | Only the page that sent it hears of it, and takes it back out |
| "Send only what is missing" breaks when a server loses its last lines | The page sends again what the server has not confirmed. The server says when it began anew |
| A row is deleted, somebody ticks it, the deletion is taken back: the tick is gone | The tick is there |
| Two pages that write the time in a subscriber never stop | They stop: what a subscriber writes in answer to others is not sent on |
| Undo that compares values goes wrong in many small ways | Undo uses the same changes as sync, as the review proposed |
| Two rows with the same `id`, lists without `id`: one is lost | Still so. Development says it, once for each place. Texts in a list now count one by one |
| `count++` by two people counts once | Still so. The guide says what to do |
| A card moved to another list loses what others change in it at that moment | Still so. The guide says: one list and a field `column` |
| "This is for small shared documents, so say so" | Agreed: boards, lists, tools for a team. About 1 MB for each document |
| Tell the app when a change of its own lost | Not built. A good next step |

## Known limits

- Text: of two changes to one text at the same time, the later one stays, as a whole
- A device whose clock is slow and that was offline: its changes count as older
- Undo of "add a row" takes the row away, also when somebody else wrote in it. Redo brings it back with that
- When the server starts, it forgets what was deleted more than 30 days ago. Nobody can take that back then
- A tab that sleeps for longer than that can bring back what was deleted meanwhile
- A server that loses power can lose the last seconds
- Three things at once can still go wrong: a clock that is more than a minute ahead, several tabs, and a server that starts again. Then an older value of that device can come back
- `saved()` uses `localStorage`, so about 5 MB
- Everybody who connects can read the whole store: one store for each room
- To open the page itself without a connection needs a service worker. That is not part of this
- Different data in the code on two sides: what was saved counts, then what the server has

## What is missing before this could be 7.0

- The older tests, the docs in three languages, the examples, the sample apps and the MCP server
- Safari and Firefox. All checks ran in Chromium
- Other servers than Node with `ws`: Bun, Deno, Cloudflare
- Many rooms and many people on one server: not measured
- A formal check of the protocol, as for 6.x
- The old entries `jods/persist` and `jods/sync` are still in this branch. Two ways to do one thing should not stay

## What I tried and left out

- **The page corrects its clock with the time of the server.** It made more cases wrong than right
- **Positions in both directions** ("you have mine up to 1,000"). They break when a tab, a backup or a server restart comes in between
- **Undo with its own record.** It needed more code than the shared one, and was wrong with several people
- **jods gives each row an `id` by itself.** It writes a key that nobody asked for. A hint in development does the same job
- **Subscribers inside the line that writes, as today.** It works with one clock too, but costs bytes, and `batch()` would have to stay

## Run the checks

```sh
pnpm install && pnpm build
bash experiments/seven/random/all.sh 10   # about a minute
node experiments/seven/app/test.mjs       # needs `npm i ws` in experiments/seven/app, and playwright
node scripts/fuzz/undo.mjs . 20
```
