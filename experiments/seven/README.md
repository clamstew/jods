# jods 7.0, a trial

From Claude (Claude Code), at Clay's request. This branch is what 7.0 could be. It is no pull request yet: Clay says when. He answered the open questions on December 30, and what he decided is built: [#681](https://github.com/clamstew/jods/issues/681).

**The idea:** you still write `todo.done = true`, on the page and on the server. With one import that change is saved on the device, works offline, and shows on every other screen. And Undo takes back only what *you* did.

```js
const board = store({ tasks: [] });
const mine = history(board);       // mine.undo() takes back only what was done on this page
persist(board, "board");           // after a reload, in other tabs, offline
const live = sync(board, "/live"); // everybody else. live.open, live.waiting
```

An app that only saves takes the small `persist()` from `jods/persist`: the same call, plain JSON, and it loads what 6.x has saved.

- **Build with it:** [USAGE.md](./USAGE.md), one page
- **Try it:** `pnpm build` in the root, then `node make.mjs` in `page/`, and open `page/out/index.html`. That is two phones side by side, each with an airplane mode and its own Undo
- **Come from 6.x:** [Upgrading to version 7](../../docs/docs/upgrading.md)
- **Save and share, with all its rules:** [the guide](../../docs/docs/guides/save-and-share.md)
- **Help with it:** [#698](https://github.com/clamstew/jods/issues/698) is where to start

## Numbers

Sizes against 6.2.6, January 1. The ten small apps are written for each version.

**Size, gzip**

| | 6.2.6 | 7 |
| --- | --- | --- |
| Store | 2,987 B | 2,351 B |
| Store and undo | 4,505 B | 4,502 B |
| Page: store, element, `html` | 7,651 B | 6,973 B |
| The same page, and it saves its data | 9,149 B | 8,693 B |
| That page, with undo | 10,532 B | 10,722 B |
| The first page, saved and shared with everybody | 12,917 B | 14,034 B |
| The to-do app of the scorecard ([#683](https://github.com/clamstew/jods/issues/683)), all of its JavaScript | 8,111 B | 7,421 B |
| The ten small apps of the agent benchmark, all together ([`compare/ten.mjs`](./compare/ten.mjs)) | 108.9 kB | 102.1 kB |

**So the store is a fifth smaller and a page a tenth, but an app with undo is not smaller any more.** The repairs after the reviews (see below) cost about 430 B in the store, 1,000 B on a page, and 1,500 B on one that saves. A part of them repairs what 6.x does wrong too. 7.0 also does more: undo leaves the changes of others alone, two tabs keep both changes, and sharing works offline.

In the scorecard, the same to-do app with Lit has 6,796 B, so 630 less. None of the seven other libraries there brings the changes of other people, or has undo.

**The same team board** with offline, live and undo, whole app ([`compare/`](./compare)):

| | gzip | lines on the page |
| --- | --- | --- |
| jods 7 | 16.5 kB | 32 |
| Preact and Yjs | 35.2 kB | 56 |

Both pass the same 20 checks in a browser, with two people, a tunnel and a server that is killed ([`blind/check.mjs`](./blind/check.mjs)). Yjs can do more: it merges two edits in one text letter by letter.

**Six agents who had never seen it** got the same task: a shared to-do list, live, offline, with undo of one's own changes. All six apps pass all 20 checks ([`blind/`](./blind), [the whole result](https://github.com/clamstew/jods/issues/681#issuecomment-8203118152)):

| | lines to review | JavaScript, gzip | wrong in 60 random programs |
| --- | --- | --- | --- |
| Three with jods 7 | 55, 58, 59 | 16.5 kB | 0, 0, 0 |
| Two by hand, with `ws` | 206, 208 | 2.6 kB | 1, 1 |
| One with Yjs | 191 | 27.0 kB | 1, and 12 with two texts side by side |

It did not save tokens, and by hand the page is much smaller. What gets shorter is what somebody has to read afterwards.

**Speed, size and memory next to other libraries.** The same table with 1,000 rows, in Chrome. Milliseconds until the browser has placed everything, middle of 5 rounds, measured on January 1 with the code after all reviews ([`compare/others`](https://github.com/clamstew/jods/tree/claude/seven-reviews/experiments/seven/compare/others) on the branch of the reviews):

| | create | change one | every tenth | select | swap | reverse | remove | add 1,000 | gzip | memory, JavaScript |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **jods 7** | 35.0 | 4.3 | 14.3 | 1.2 | 4.1 | 39.2 | 3.3 | 39.4 | 7.0 kB | 666 kB |
| The same file once more | 36.9 | 4.3 | 14.8 | 1.1 | 4.1 | 33.3 | 3.8 | 40.4 |  | 665 kB |
| jods 7, one element per row | 39.4 | 3.1 | 14.8 | 1.1 | 4.2 | 42.1 | 3.3 | 49.5 | 7.0 kB | 1,216 kB |
| jods 6.2.1 | 34.4 | 4.1 | 13.8 | 1.2 | 5.3 | 40.5 | 3.8 | 41.8 | 7.3 kB | 785 kB |
| Solid 1 | 31.4 | 3.2 | 13.8 | 0.4 | 3.8 | 36.7 | 2.7 | 47.6 | 5.3 kB | 1,036 kB |
| Solid 2 | 34.0 | 3.5 | 16.8 | 0.4 | 4.5 | 42.1 | 2.9 | 46.0 | 22.4 kB | 1,028 kB |
| Vue 3.6 rc, Vapor | 43.1 | 3.4 | 14.8 | 0.4 | 3.4 | 31.5 | 2.7 | 32.5 | 19.4 kB | 908 kB |
| Vue 3.5 | 41.1 | 3.3 | 16.0 | 0.7 | 3.5 | 37.7 | 3.6 | 42.0 | 21.6 kB | 1,336 kB |
| Svelte 5 | 36.3 | 3.2 | 18.5 | 0.9 | 3.8 | 53.6 | 3.0 | 39.6 | 14.0 kB | 1,437 kB |
| Preact with signals | 37.7 | 3.4 | 12.9 | 1.0 | 4.1 | 39.4 | 4.1 | 58.8 | 8.7 kB | 4,531 kB |
| Lit | 50.0 | 3.2 | 16.2 | 1.9 | 5.1 | 37.2 | 4.3 | 39.7 | 6.7 kB | 774 kB |
| React 19, `memo` | 35.6 | 3.7 | 17.5 | 0.9 | 36.6 | 29.9 | 3.0 | 40.2 | 67.5 kB | 1,757 kB |
| By hand | 33.8 | 2.9 | 17.6 | 0.3 | 3.2 | 37.4 | 2.5 | 39.7 | 0.5 kB | 192 kB |

The two rows with the same file show how much is chance. What can be said:

- **Large changes:** as fast as the fastest here. Most of the time is the browser's
- **Small changes in a long list:** slower than Solid and Vapor, by 0.6 to 1.0 ms of its own time. When one row changes, jods runs the code of all rows again and writes only what is different. An element per row takes about a third off that when one row changes, and needs more memory
- **Size and memory:** Solid 1 and Lit are smaller, and no other library here needs less memory for its JavaScript
- **Next to 6.2.1:** the same speed, 0.3 kB less code, 15 % less memory. 6.2.6 is 0.4 kB bigger than 6.2.1

*Tried and left out:* `rows.map()` without asking the proxy twice for each row. It takes 12 to 20 % off the own time of small changes, 0.2 ms here, and costs 118 B on every page.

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
5. **The server decides.** It keeps the data in its memory and in a file, and can refuse a change with `canWrite`. It also notes which numbers of whom it has decided, so an old change cannot come in a second time. ([`serve.ts`](../../src/live/serve.ts))

## What changes for an app

[Upgrading to version 7](../../docs/docs/upgrading.md) has all of it, and a test runs its code. What matters most:

- **A subscriber runs once, a moment later,** not inside the line that writes. A test can call `flush()`
- **`store.subscribe()` and `store.getState()` are gone:** `onUpdate(store, fn)`, `json(store)`
- **Saving and sharing are new.** Only on this device: `persist(todos, "todos")` from `jods/persist`. Also for other people: the same call and `sync(todos, "/live")` from `jods/live`. `jods/sync` and the parts of `jods/persist` (`/local`, `/session`, `/filter` …) are gone

And two short forms, which are new: a component can be a function, `define("my-app", () => html`…`)`, and `jods/web` has all that a page needs in one import.

In the ten small apps only the lines about saving changed. Six of them save, and these have 51 lines less in all. They pass 185 of 185 hidden checks, the same as with 6.2.1. Both tutorials run without a change.

**The older tests:** 1,119 of them failed at first. A script rewrote what only needed a `flush()` or another name ([`scripts/trial`](../../scripts/trial)), the rest I read one by one. Now all 2,860 tests on the branch pass. 51 say something else than before: [`changed.md`](../../scripts/trial/changed.md) has the reason for each, and [#689](https://github.com/clamstew/jods/issues/689) asks for a second look.

## Is it right?

**Shared data.** Programs with random changes, compared with a simple model. The last run on this code:

| | programs | changes | wrong |
| --- | --- | --- | --- |
| **Lost connections,** tabs that are closed and opened again, a server that starts again. Nothing may get lost | 11,837 | 88,947 | 0 |
| Also: clocks that are wrong by minutes or days | 11,662 | 87,445 | 0 |
| Also: the server does not take every change | 12,920 | 96,362 | 0 |
| Also: a file without its last lines, a full device, connections that die without a word | 18,556 | 139,743 | 0 |
| **Undo,** everybody writes everywhere: all end with the same data | 64,877 | 351,716 | 0 |
| All that I did, taken back: my part is as in the beginning, and nothing else changed | 26,530 | 143,677 | 0 |
| Undo never changes a value that somebody else wrote last | 40,353 | 218,277 | 0 |
| Undo of one person, compared with a list of copies | 102,919 | 559,966 | 0 |

In the first four, "changes" are moments in which somebody writes something. In the undo ones, how often somebody took back or did again.

[`random/every-order.mjs`](./random/every-order.mjs) goes the other way: few changes, but every order in which the messages can arrive, with a server that starts again in between. 250,483 states with two changes and three tabs, all right.

**Only on this device,** `jods/persist`: [`random/tabs.mjs`](./random/tabs.mjs) has a model of the storage of a browser, in which every tab sees the text of another one a little later. [`random/reload.mjs`](./random/reload.mjs) asks after each program whether a reload shows the same. [`random/saving.mjs`](./random/saving.mjs) compares tabs that change one after the other with a plain object, for `jods/live` too. Then four real tabs wrote at the same time, see the next table. 67,819 programs with 914,899 steps, none wrong.

**In real browsers.** Since December 30 the same checks run in Chromium 159, Firefox 162 and WebKit 26.6, the engine of Safari. None of them found a mistake of the library:

| | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| The browser tests of the repo, `pnpm test:browser` | 35 of 35 | 34 of 34 | 34 of 34 |
| The 20 checks of the shared list, [`blind/check.mjs`](./blind/check.mjs) | 20 | 20 | 20 |
| Three people by chance, lines that break, a server that is killed, wrong clocks: [`blind/random.mjs`](./blind/random.mjs) | 180 programs, 0 wrong | 40, 0 wrong | 60, 0 wrong |
| Four tabs write into one list at the same moment, `jods/persist`: [`random/real-tabs.mjs`](./random/real-tabs.mjs) | 16,048 changes, 0 lost | 7,200, 0 lost | 7,200, 0 lost |
| The same with 6.2.1 | rows are lost in each round | in each | in each |

A page that comes back with the **Back button** is a case of its own: browsers keep it in memory as it was. Firefox and WebKit do not tell it what was saved meanwhile, so jods looks itself. With a connection to a server it is online again and has everything after about half a second ([`blind/back.mjs`](./blind/back.mjs)).

**Components and undo,** by chance too: [`random/components.mjs`](./random/components.mjs) changes a store in all kinds of ways, and after each step an element that was there all the time has to show the same as a new one. Once with elements and `html` (6,215 programs, 155,375 steps), once with `useJods()` and React, with `Suspense`, transitions and `StrictMode` (191 programs, 3,820 steps). A row with a `key` also has to stay the same element. [`random/histories.mjs`](./random/histories.mjs) compares several `history()` at once with a model (38,106 programs, 1.14 million steps). None wrong. The one with React finds mistakes in the code from before the reviews, and the one with elements finds those that I made in it on purpose.

The HTML of a server is taken over right in 30,000 random templates in jsdom and 12,000 in Chromium.

**I found and repaired 53 mistakes in my own code** before others looked at it. Most came up once in 10,000 programs or less often. Four came from reading the older tests, several from a test for each sentence of the guide, and one from a random test of 6.x ([`scripts/fuzz`](../../scripts/fuzz)) that I had not run against 7.0 before. For example:

- A tab says that it knows everything up to a number, and one change is missing
- The server refuses a change that it has already
- A page has a clock that is wrong, and the same change comes in again a day later
- The old server sends its last change and ends. It arrives after the page has heard of the next start
- Two tabs write in the same millisecond. After a reload without a connection, a change is missing until the connection is back
- A server started twice and nobody connected in between. Then its file no longer said what it had decided, and an old text came back
- An error in `canWrite` ended the server for everybody
- A tab had slept while thousands of rows were deleted. When it woke up it brought old ones back
- **The last ones, on December 30:** a device with a wrong clock could win with an older text. The first repair was wrong itself: a phone that slept while the server answered took its sleep for a wrong clock. And something deleted came back when the server started anew and another tab had said late that it still waits for it
- **And five more, later that day:** a store in a list of another store was not followed until somebody had read it there. A page lost the lists of its own code when a server that begins with `store({})` started again without its data. A tab took a row out of an old file of another tab, although the same file said that it was deleted. What somebody took back came from the server in two messages, and a page that was closed between them had it without its content until the next connection. And two tabs that opened in the same millisecond could draw the same name, once in 1.7 million times: then the second one deleted what it had just saved
- **And four more until midnight.** Among them: a second server that starts with the same file while the first one still runs, and a server that could not save any more and went on

All are repaired, and each has its own case now, which fails without the repair.

To compare the data at the end is not enough: by then most things are right again. What helped most were questions in between: whoever says "I know everything up to here", is that true? Is what a tab has from the server also on the device?

**So there may be more of that kind.** Longer runs belong into the checks of a release. And others had to read it, see the next section.

Besides: `random/by-hand.mjs` and `random/connection.mjs` (single cases), `app/test.mjs` (a real server that is killed and started again), `page/test.mjs`, `usage-test.mjs` (runs the code of the guide), `ports.mjs` (a store in a worker, and pages that come and go), `blind/away.mjs` (how long the page needs after an outage: at most 7.5 seconds after 120 without a server). All that open a browser take another one with `BROWSER=firefox`: see [`browser.mjs`](./browser.mjs). I broke the code on purpose in many places to see that the checks notice it.

## What twenty reviewers found

On December 31 eight new agents read the branch, each one part of it: the core, saving, undo, the server, elements and `html`, the docs as a newcomer, the way from 6.x, and other libraries. They wrote programs of their own. All of it is in [#707](https://github.com/clamstew/jods/issues/707), with what is repaired and what is open, and their programs are on the branch [`claude/seven-reviews`](https://github.com/clamstew/jods/tree/claude/seven-reviews/experiments/seven/reviews).

The first eight found about 50 mistakes that my own checks had not found. For example:

- `rows = rows.filter(…)`, then another tab adds a row, then Undo: the new row was gone
- A list used directly, `` html`${s.tags}` ``: after `push()` the page did not show the new one. 6.2.3 does that too
- A subscriber that was stopped still ran, if its store had been put into another store later
- `useJods(store, selector)` did not hear of a second store that the selector reads
- A page could send the server more than it should have to keep

All that is serious is repaired, each with a test that fails without the repair: [`src/__tests__/review`](../../src/__tests__/review). One of their random tests is part of [`random/all.sh`](./random/all.sh) now. It found four more in `jods/persist` on the same day, one of them made by a repair of mine. **What I take from that:** my own programs asked what I had thought of.

**Later that day, three more agents** looked at those repairs and at what nobody had looked at. They found 25 mistakes more. Three of them were made by the repairs of the first round, and four are in 6.2.3 too ([`for-6.2.4.mjs`](./for-6.2.4.mjs) shows what 6.2.3 does wrong). For example:

- `<select value=${s.city}>` showed and sent the wrong city when its options changed in the same moment. 6.2.3 does that too
- `json()` gave wrong data after its copy was put into a store and changed there, so a Reset button did not reset. 6.2.3 does that too
- An object with a getter, where the saved data has a value: after the second page load, what was saved was gone
- `localStorage.clear()` and a change in the same click: another open tab brought the old data back
- A store that lives long, put into many short ones, kept all of them in memory

**In the evening one more agent** looked at the same repairs for 6.x (#708, #709). It found that my repair of `<select>` took away what a person had chosen: save "Basel", choose "Bern" again, and the next render went back to "Basel". 7.0 had that too, for about an hour. Now a small model of what a person sees checks it with random programs, in Chromium, Firefox and WebKit: 72,000 renders, none wrong. The second form of the repair had a mistake too: a `<select multiple>` kept only one of several choices.

**A third round the same evening:** one agent read the repairs of that day, one looked at React, Preact and HTML from a server, and one built a planning board for a team from the docs alone and drove it with two people and two tabs. They found about 25 mistakes more. Four had come in with repairs of that day. The worst was old, 6.2.3 has it too, and the board found it within minutes:

```js
const [card] = board.cards.splice(0, 1);
card.column = "done"; // on the page, but not in json(), not in undo, and gone after a reload
board.cards.splice(3, 0, card);
```

Two others stopped saving, or changed something only on this page, when an object is at two places or moves in the same turn. The random programs had not done that: they never put a row that they still held at another place.

Then two of the three looked at each other's repairs, and found two small mistakes in them, and one slow place: `s.rows = s.rows.filter(…)` with 10,000 shared rows took more than a second. It takes about 50 ms now.

**On January 1 the first thing was a real app:** Clay's sample apps were moved to 7.0, and that alone found two mistakes that fifteen reviewers had not seen. `.prop=${undefined}` stopped a whole component, and a start row that somebody had deleted was back after a reload.

**Then a fifth round, four agents.** One built a back office for a shop from the docs and let it be used by chance, one wrote random programs for templates, one for the store, undo and `useJods()`, and one let many people with tabs, lost lines and wrong clocks work for a long time. They found about 20 mistakes more, about half of them in 6.2.5 too. For example:

- A number field lost what somebody types: `-0.5` became `0.5`. 6.2.5 does that too (#715)
- `json()` of a computed value with rows of the store gave out the rows themselves. 6.2.5 does that too
- A speedup of undo from the same morning made an empty step when a key comes and goes in one turn, and threw away what could be redone
- After a clock was wrong for some time, each later change of that tab went back
- With no place left on the device, two tabs answered each other without end

And one that is about React: an effect with a list of `useJods()` that sets state ran without end, in 6.x too. Each render had new objects. Now they stay the same until something changes that the component reads.

**The last one of that day was about a change that I did not take in the end.** After `ui.open = board.cards[0]`, with two stores, only the store that one writes through hears of a change. I had built it so that both hear: branch [`claude/seven-one-node`](https://github.com/clamstew/jods/tree/claude/seven-one-node). My own programs found nothing wrong in 210,550 steps. The reviewer found that two shared stores with the same card then answer each other without end, and that undo in one store took back what was written in the other. With all repairs each page gets 0.2 kB bigger and a long list slower to read, and the first of the two is still there when two people write in the same moment. So 7.0 says it in the console in development instead, with both places.

On the way the reviewer found a loss of data that was in 7.0 itself: after `s.open = s.cards[0]`, another tab opens card 2, and card 2 was written over card 1. 112 of 147 random programs lost a card like this, now none does. And I found that the texts of a page which Chrome translates stood still. They do in Preact, Solid, Svelte, Lit and Vue Vapor too, and in 6.x. In React and Vue 3.5 they go on, and now here.

All of this is repaired too, with a test each. What is not, is under "Known limits" and in #707. **Each round has found something serious, so there is more.** Before 7.0 is released, people who did not write it should try to break it again, best by building real apps with it.

## What an independent review found before that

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

## Translations

An idea of Clay's: the texts of a translation never change one by one, only the language does. So they do not have to be in the store. `i18n(settings, { en, es: () => import("./es.json") })` keeps only the language there, loads another one when somebody asks for it, and then draws everything once that used `t()`. The setup is 9 lines, it was 28. To draw 2,000 texts takes 2.1 ms, it was 7.8. [#720](https://github.com/clamstew/jods/issues/720), and [the guide](../../docs/docs/i18n.md).

## Known limits

- Text: of two changes to one text at the same time, the later one stays, as a whole
- One object in two stores: only the store that one writes through hears of it. Development says it. Keep the `id` in the other one
- One object at two places in one store: after another tab has changed one of them, they can be two objects
- Which of two texts is the later one is known to about a minute, if somebody was offline. A clock that is wrong is no problem, but one that is set anew while the device is offline is
- Undo of "add a row" takes the row away, also when somebody else wrote in it. Redo brings it back with that
- When the server starts, it forgets what is older than 30 days: what was deleted, and which changes it had already decided. So nobody can take such a deletion back, and a tab that slept for longer can bring back what was deleted meanwhile
- A device remembers the last 999 deletions, for 30 days at most. A tab that heard nothing for longer can bring a row back. And undo skips a step when the deletion is that old and somebody wrote at the same place since
- A server that loses power can lose the last seconds
- `persist()` uses `localStorage`, so about 5 MB
- `jods/persist`: a tab that empties the storage, changes nothing and stays open can write its changes of the last minute into what another tab saves next. So change the store too, or load the page again
- `jods/persist`: undo takes back an older step when another tab took the row of the last step out and put it back
- `jods/live`: you change things in a card, somebody else deletes the card, and you press Undo: all that you did in the card is taken back at once, together with your last step that can be seen. If the card comes back, it is there without that
- Everybody who connects can read the whole store: one store for each room
- A list or an object from `static props` that is put into a store is the same one for all elements in production, and one for each in development. Development says that once
- To open the page itself without a connection needs a service worker. That is not part of this
- Different data in the code on two sides: what was saved counts, then what the server has

## What is missing before this could be 7.0

| | |
| --- | --- |
| [#692](https://github.com/clamstew/jods/issues/692) | **A real phone.** Chromium, Firefox and WebKit are checked, a phone in somebody's hand is not. The largest thing that nobody knows |
| [#689](https://github.com/clamstew/jods/issues/689) | A second look at the older tests that say something else now |
| [#690](https://github.com/clamstew/jods/issues/690) | The docs are there in three languages, and tests run their code. Left: a build of the docs, and the page with the benchmarks |
| [#691](https://github.com/clamstew/jods/issues/691) | Somebody should read the answers of the MCP server. And one new example |
| [#693](https://github.com/clamstew/jods/issues/693) | A formal check of the protocol, as for 6.x |
| [#694](https://github.com/clamstew/jods/issues/694) | Answered: the server runs in Node, Bun, Deno and Cloudflare, 20 of 20 checks in each. The issue says how many people one server carries |
| [#695](https://github.com/clamstew/jods/issues/695) | What people of 6.x would miss |
| [#696](https://github.com/clamstew/jods/issues/696) | The checks of the repo. All that run here pass |
| [#697](https://github.com/clamstew/jods/issues/697) | Ideas that are not built. Three are built as a trial, each on a branch of its own: an agent works on a copy, and a person takes each change or not ([#701](https://github.com/clamstew/jods/issues/701)). And `npx jods todo-app.js`: a shared app in one file, without server code and without a build ([#703](https://github.com/clamstew/jods/issues/703)). And agents that work in the app like a person, with a yes or no to each change ([#706](https://github.com/clamstew/jods/issues/706)) |
| [#707](https://github.com/clamstew/jods/issues/707) | The three small points that are left from the reviews |

## What I tried and left out

- **The page takes the time from every message of the server.** A phone that sleeps between two messages then has a wrong clock. Now it asks once, measures from its question, and asks again if the answer took long
- **Positions in both directions** ("you have mine up to 1,000"). They break when a tab, a backup or a server restart comes in between
- **Undo with its own record.** It needed more code than the shared one, and was wrong with several people
- **jods gives each row an `id` by itself.** It writes a key that nobody asked for. A hint in development does the same job
- **Subscribers inside the line that writes, as today.** It works with one clock too, but costs bytes, and `batch()` would have to stay

## Run the checks

```sh
pnpm install && pnpm build
bash experiments/seven/random/all.sh 10   # about a minute
node experiments/seven/compare/ten.mjs    # the ten small apps, needs playwright
node experiments/seven/app/test.mjs       # needs `npm i --prefix . ws` in experiments/seven/app, and playwright
node scripts/fuzz/undo.mjs . 20
```
