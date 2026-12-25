# next: the base for 5.0

A smaller core with the API of 4.7. `jods/batch`, `jods/history`, `jods/persist`, `jods/persist/local` and `jods/sync` run on it. main is merged up to 4.9.1 and its docs (6cd65753a).

**The rule: code that is right in 4.7 stays right.** It costs about 1.5 kB, see below.

**Run:** `experiments/lab/README.md` for speed, size and random programs, `npx vitest run` for the tests. The tables below: `NPM_JODS=<4.7.1 from npm>/dist node --expose-gc experiments/lab/check/final.mjs`.

## Against 4.9.1 from npm

Measured on December 25, after main was merged. Minified and gzipped, with `size-limit`.

| A page with `store`, `element` and `html` | 4.9.1 | next | |
| --- | ---: | ---: | ---: |
| Nothing else | 9,162 B | 8,621 B | -541 B |
| and `jods/persist/local` | 10,152 B | 9,571 B | -581 B |
| and `jods/persist/session` | 9,759 B | 9,236 B | -523 B |
| and `jods/persist/indexeddb` | 10,192 B | 9,664 B | -528 B |
| and `jods/persist` | 13,098 B | 12,270 B | -828 B |
| and `jods/history` | 12,631 B | 12,102 B | -529 B |
| and `jods/batch` | 10,035 B | 8,925 B | -1,110 B |
| and `jods/sync` | 13,676 B | 12,767 B | -909 B |
| `store()` only, without the page | 4,481 B | 3,609 B | -872 B |

`.size-limit.json` has larger numbers for `history`, `persist/local`, `html`, `element`, `stream` and `batch` than on main. There each file is measured alone, and here each of them brings the core along. In an app with a store the core is there once.

**Speed and memory were not measured again.** The tables below compare with 4.7.1. Since then 4.9.1 made `batch()` faster (#528), so that advantage is smaller now.

### What merging 4.9 took

- **`jods/persist/local`** has the logic of 4.9 for two tabs (#501). To keep subscribers quiet while values go in, 4.9.1 uses two private fields of the old core. Here it is `open(store)` and `close()` of the new one, as in a batch
- **`jods/persist`** no longer reads computed values to leave them out afterwards. Here one that throws made `persist()` throw. In 4.9.1 it does not
- The hint for two stores with the same key (#510) reads with `untracked()`
- All else in the core that 4.9 changed were comments, types, and the end of a batch (#528), which works in another way here

## Against 4.7.1 from npm

Bytes are minified and gzipped. Times are the middle of many runs, in Chromium, on a busy machine: compare the columns, not the numbers.

| Better | 4.7.1 | next |
| --- | ---: | ---: |
| `store()` only | 4,522 B | 3,621 B |
| Page with `store`, `element` and `html` | 9,206 B | 8,549 B |
| `json()`, added to that page | 955 B | 625 B |
| `jods/batch`, added | 876 B | 305 B |
| Memory for a row on the page | 1,783 B | 494 B |
| 1,000 elements that read one key: first drawing | 20.7 ms | 16.9 ms |
| A write to that key | 5.0 ms | 3.1 ms |
| `json()` after an edit, 1,000 rows | 0.185 ms | 0.065 ms |
| One write, 100 subscribers that read the key (#487) | 37 us | 30 us |
| One object in two places (#460): wrong of 6,000 random programs | 4,586 | 0 |

| The same | 4.7.1 | next |
| --- | ---: | ---: |
| First `subscribe()` to a list of 1,000 | 0.28 ms | 0.27 ms |
| `jods/sync`, added | 4,484 B | 4,525 B |
| `jods/persist`, added | 3,663 B | 3,617 B |

| Worse | 4.7.1 | next |
| --- | ---: | ---: |
| A subscriber that reads 1,000 rows, after one edit | 0.31 ms | 0.39 ms |
| The first write to an object under another key, once, when someone reads only a list of 1,000 | 0.04 ms | 0.5 ms |
| The same with a list of 10,000 | 0.02 ms | 6 ms |
| A write to a key that none of 1,000 elements reads | 0.8 us | 13 us |
| A write to a key that none of 100 subscribers reads | 2.1 us | 2.6 us |
| A subscriber that reads only the length of a list, after one edit | 1.7 us | 2.8 us |
| 1,000 subscribers with a key each of one object, one write | 0.89 ms | 1.00 ms |
| A write that nobody reads | 0.7 us | 1.0 us |
| `jods/history`, added (next has undo for a Date, Map and Set, #494, which 4.7.1 does not have) | 3,380 B | 3,481 B |

**A correction:** until December 25 this table said 1.4 us for "a key that none of 1,000 elements reads". That was the number of another test with the same label. With the right label the core of then needed 49 us. A write now goes past those who read only other keys, so it is 13 us.

**The list of 10,000:** an object may be in the list and under another key too (#460), and only a look at the list can tell. It is needed once for a list, and not at all when all who listen to it listen to the whole store too, as `persist`, `history`, `sync` and `onUpdate()` do: then it was 6.1 ms and is 0.1 now. A write to another store still needs the look. Both changes together cost 1 B.

### Drawing

A table of 1,000 rows in Chromium. 21 rounds on December 25, on a machine that did little else. Middle, and in brackets the lowest and the highest. Raw numbers: `bench/next.json`. The same table for discussion: [#304](https://github.com/clamstew/jods/issues/304#issuecomment-8061405391).

| Milliseconds | 4.7.1 | next | next with `row()` | Preact with signals |
| --- | ---: | ---: | ---: | ---: |
| Draw 1,000 rows | 32.9 (29.7-56.9) | 30.9 (28.4-46.6) | 31.5 (28.3-47.9) | 32.6 (30.6-61.1) |
| Edit one row | 4.9 (4.1-6.5) | 3.7 (2.7-4.6) | 2.7 (2.1-3.5) | 2.3 (1.8-2.9) |
| Edit each tenth row | 17.4 (13.4-27.6) | 17.0 (10.4-27.3) | 13.9 (11.2-20.9) | 14.1 (11.3-21.9) |
| Select a row | 2.9 (2-4.8) | 1.3 (1-1.6) | 1.7 (1.3-2.3) | 0.9 (0.8-1.1) |
| Swap two rows | 6.4 (5.1-8.4) | 4.6 (3.4-7.1) | 4.4 (3.7-10.1) | 4.5 (3.6-6) |
| Turn the list around | 32.3 (26.9-50.5) | 31.6 (28.4-63.5) | 35.8 (28.1-57.8) | 32.1 (28.9-67.2) |
| Remove a row | 5.8 (4.9-7.6) | 4.0 (3.3-5.7) | 5.3 (4-7.1) | 3.1 (2.6-4.5) |
| Add 1,000 rows | 50.6 (43.8-69.7) | 54.4 (37.8-75.9) | 51.0 (39.6-69.6) | 48.3 (42.9-73.3) |
| JavaScript memory for 1,000 rows, with the data | 2,268 kB | 805 kB | 1,121 kB | 4,128 kB |
| Code of the page | 9,527 B | 8,972 B | 9,425 B | 8,562 B |

Read it with the ranges: where they overlap a lot, there is no difference to speak of.

- **Faster than 4.7.1:** edit one row, select, swap, remove
- **Only as fast as 4.7.1:** draw 1,000 rows, edit each tenth row, turn the list around, add 1,000 rows. For "add" the middle is even higher than that of 4.7.1
- **Slower than Preact with signals:** edit one row (1.4 ms), select (0.4 ms), remove (0.9 ms), and the middle for each tenth row and for "add". Its page is also 410 B smaller
- **The same as Preact with signals:** draw 1,000 rows, swap, turn around
- **Less than both:** memory. The elements of the page themselves need about 8,000 kB more, with each library

#### What `row()` gives

One row is drawn alone, so an edit takes 2.7 instead of 3.7 ms, and each tenth row 13.9 instead of 17.0 (these ranges overlap). It costs a slower select (1.7 instead of 1.3 ms), a slower remove (5.3 instead of 4.0), 316 kB more memory for 1,000 rows, about 450 B of code, and a second way to write a list.

| Milliseconds, script only (*) | next | next with `row()` | Preact with signals |
| --- | ---: | ---: | ---: |
| Edit one row: in the call, then drawing | 0.32 + 1.36 | 0.29 + 0.21 | 0.07 + 0.18 |
| Select a row | 0.07 + 1.55 | 0.46 + 1.60 | 0.29 + 0.75 |
| Remove a row, the first change after a new list | 0.28 + 1.48 | 0.29 + 2.96 | 0.09 + 1.05 |
| Remove a row, later | 0.22 + 1.41 | 0.22 + 1.30 | 0.07 + 1.08 |

(*) `performance.now()` around each part, 5 rounds, with other programs running: compare the columns. The layout of the browser comes on top, 0.2 ms for select and about 3 to 4 for the others, much the same for all three.

- **Remove** is slower only once. The first drawing of a list remembers nothing, because many lists never change. The second one makes 1,000 watchers, and the test removes a row right after a new list. To make them earlier would only move that 1.5 ms to the first drawing
- **Select** is slower because each row reads `s.selected`. All 1,000 hear of the write one by one, and then each is drawn on its own, though only two look different
- **A fix that makes it a clear win was not found.** At best, select and remove would be as fast as without `row()`, and what is left is about 1 ms for an edit in 1,000 rows

#### Why edit and select take longer than in Preact with signals

There, each label is a signal of its own, so an edit writes one text. Here the element runs again and makes and compares all 1,000 rows, which is 1.4 instead of 0.2 ms. In the profile of an edit about 0.4 ms go to running the row function, 0.65 to comparing the values of each row (`set`, `update`, `content`, `flat`), 0.45 to noting what is read (`get`, `read`, `skip`, `relink`), and the garbage collector needs 0.4 instead of 0.25. Another 0.25 ms are in the call itself: `rows.find()` goes through the store for each row it looks at. Select has the same full drawing, but Preact has to ask 1,000 computed values there, so it is only 0.4 ms ahead. The profile counts the profiler's own cost too, so its parts add up to more than the times above.

#### The first change on a new page

This is what a visitor feels. A second machine that did nothing else changed each tenth row, 15 rounds taking turns. Middle, in ms:

| | 4.7.1 | next | next with `row()` | Preact with signals |
| --- | ---: | ---: | ---: | ---: |
| The first change, all of it | 19.6 | 19.5 | 21.9 | 13.3 |
| of that, drawing | 5.2 | 5.0 | 8.3 | 0.4 |
| Layout, any change | 13.9 | 13.2 | 13.1 | 13.7 |

Later, "next" draws the same change in 1.6 ms. **Why the first one is slow:** the browser has not optimised the code yet, and here that code goes over all 1,000 rows. When the code had run before, the first change of a new list was drawn in 1.7 instead of 7.0 ms (another, busy machine, one row edited, 9 rounds). Only `row()` really sets something up then: its 1,000 watchers, 8.7 ms even when the code had run before.

**Correction:** this page said that the layout takes 20 to 22 ms with jods and 16 to 17 with Preact when a column gets wider. That is not so. The second machine found no difference in layout: a second copy of Preact took 13.2, and all ranges overlap.

To measure again, on a machine that does nothing else:

```bash
pnpm build && CHROME=<path of Chromium> node bench/run.mjs 21 --next   # about 10 minutes, writes bench/next.json
```

The programs for #460 are new and harder than those in the issue, so do not compare 4,586 with the numbers there.

**100 subscribers (#487):** most of the time is what they read themselves. A trial that did not note what they read was at most 28% faster (34 to 24 us), and it was not safe. A subscriber that reads nothing itself, and only takes the state, keeps its list now.

## What the rule costs

Each part was taken out alone and the page weighed again. That was on December 24, when the page had 8,103 B. The parts overlap, so they do not add up exactly to the difference to the smaller core of before (7,409 B for the table page).

| Rule of 4.6 | Bytes | Without it, an app would see |
| --- | ---: | --- |
| 1. Who read `s.items` hears of every change inside | 310, and 55 more so that every reader hears `push()` and `sort()` | Code that takes the list and reads it later, for example in a timer, misses changes |
| 2. A subscriber that changes what it reads runs twice, then stops | 17 | It runs once, and does not see its own change |
| 3. `batch(a)` holds only the subscribers of `a` | 86 | Subscribers of `b` hear at the end of the batch too |
| 3b. After a batch, a subscriber also runs for a value that was written and is the same again | 22 | One run less |
| 4. Subscribers run inside of the write | 176 | A subscriber that writes, and then reads what another one makes of it, gets the old value |
| Two copies of jods on one page | 13 | Computed values, `batch()` and elements of the other copy show old values |

`jods/batch` itself went from 55 to 314 B, mostly for `previous`: the values from before the batch, nested ones too.

Added since then, 445 B together, not measured one by one:

- A reader hears of an object that it did not look at, for example because it was paused. Found by the independent check: `sync` with `throttleMs: 0` lost edits (`subscribe-pause.test.ts`, `sync-passes-on.test.ts`)
- Computed values that read each other through `json(store)` are right. Before, a subscriber of them ended in a stack overflow (`computed-circle.test.ts`)
- The first `subscribe()` to a long list does not look at all of it (`below-a-key.test.ts`)
- A subscriber notes nothing below a root key that it read

## What a 4.7 app can still notice

Code that is right in 4.7 should stay right. These are the differences the tests of main and random programs showed. Each has a test here, or the test of main was changed and says so.

| Where | 4.7 | next |
| --- | --- | --- |
| **Subscribers** | | |
| The same function given to `subscribe()` twice | One subscription; one `stop()` ends both | Two, each with its own `stop()` |
| Reads only a computed value, and that stays the same | Runs | Does not run |
| Calls `json(store)` | Hears of plain keys | Hears of what the computed values in it read, too |
| **Reads another store as a whole, with `json()`, `JSON.stringify()` or `getState()`, and writes to that store later, for example `status.savedAt` after a request** | Does not hear of the other store, so it ends after one request, in 4.9.1 too | **Hears of its own write, and never ends.** Open decision, see below |
| A store inside a store, written by its own name | The outer one's subscribers hear nothing | They hear |
| Order, when several stores are read | Those of the written store last | The order in which they subscribed. After a write inside of an object, those of that store first |
| Asks for the list of keys, for example `Object.keys(store)`, and a batch writes keys that were there | Does not run | Runs once |
| `previous` in a batch with nested writes | Can have new values | The values from before the batch |
| `undo()` after `history.destroy()` | Readers of `canUndo` hear nothing | They hear |
| `history.destroy()` in a subscriber, while `jods/persist/local` takes over what another tab saved | The values arrive one by one, so the history does not have that step | They arrive together, and it has the whole step (`other-tab.test.ts`) |
| **Computed values** | | |
| With a setter, in a batch | Set at the end | Set at once |
| One that throws, in `json()` | The second `json()` does not throw | Throws until something changes |
| Read each other through `json(store)` | Can stay old | Right |
| **Elements** | | |
| `json(store)` or `getState()` in `render()` | Not followed, so it goes stale | Followed |
| `key` on an element inside of a template | Stays as an attribute | No attribute; a new key makes a new element |
| `<textarea>${text}</textarea>` | Sets the text once | Sets the value |
| Rows with custom elements | Made and connected one by one | All made, then connected |
| **Two versions on one page** | | |
| `batch(store)` with a store of the other version | Works from 4.5 on | Throws "batch expects a jods store root" |
| `store.__isProxy`, `store.__raw`, `Symbol(jods.sc)` in `Reflect.ownKeys(store)` | There, not documented | Gone |

The docs that say otherwise have to change with it, in all languages: faq (`textarea`), which-tool (`json()` in `render()`), and the hint for one object under two keys in the API reference.

## Done

- A field next to a hole of the outermost template stays when the first content of the hole leaves (`first-hole.test.ts`)
- `subscribe(st => st.a + other.total)` hears of `a`. The same with a key of another store, which 4.6 misses (`subscribe-other-store.test.ts`)
- A subscriber that read nothing for a while hears of objects that were replaced meanwhile. Without this, `jods/sync` lost a new key in 1 of 300 random sessions (`subscribe-pause.test.ts`)
- A handler that writes a text and then a part of it corrects the field (`write-and-back.test.ts`)
- An element with `onrender()` and a computed value is not drawn for a write that does not change what it shows
- `json()` has the order of the keys of now. No warning from `setState()` for a computed value with a setter
- Two copies of jods on one page (one by `import`, one by `require`) work together: they share one counter, `globalThis[Symbol.for("jods.5")]` (`two-copies.test.ts`)
- What someone types into a field is one undo step (#473)
- A function in `row()` may use the list too, its third argument
- A store inside a store (#444). One object under two keys works, so the hint of #469 is not needed here and is not in
- A write to one key does not ask those who read only other keys of the same object. 100 of them made a write 7 times slower before (`other-keys.test.ts`)
- The first write under another key does not look through a long list when all who listen to the list listen to the whole store too, as `persist`, `history`, `sync` and `onUpdate()` do
- Main's fix #499 is not needed here: its tests passed without a change
- History has no hooks in the store. Reading `canUndo` first records what was written

## Decisions, open for Clay

- **An app that ends today can loop.** A subscriber of one store saves two stores with `json()` and then writes the time into the second one. 4.9.1 sends one request, next sends one after the other without an end. That is against the rule. But following everything is also why an element here never shows old values of another store, which 4.9.1 does (#443, #505). Three ways: follow other stores only in elements and computed values; follow them everywhere and name it as a breaking change; or stop and warn in development
- **`persist/session` is 823 B and `persist/indexeddb` 1,261 B.** That is 3 B and 1 B over the limits of main. The limits on this branch are exactly these sizes
- **Is the rule worth its bytes?** The table above says what each part costs. Without 1 to 4 the page is at most about 670 B smaller. For 4 it would be less: running them after the write needs a queue, which is not in the 176 B
- **Does `row()` go in?** `.map(line)` always draws all rows, so code that is right in 4.7 stays right. `const line = row((todo) => html...)` from `jods/html` draws rows alone. Its function may use its item, the index, the list and stores; development names one that uses something else. See "What `row()` gives" for what it is worth. The name is open too
- The subscribers of a store hear of changes in a store inside it, also when made by its own name
- `json(store)` in `render()` is a normal read, so it does not go stale

## Tests

All 2,841 pass with 4.9.1 merged, 4 are skipped, on the build of `pnpm build`. Before that merge also the 317 of `packages/mcp`. Types, lint and the checks of the package pass. `knip` names the same files as on main when `packages/mcp` is not installed, and `AGENTS.d.ts`.

| More checks | Result |
| --- | --- |
| After merging 4.9.1: `scripts/fuzz/fuzz.mjs dist --oracle` for 50 seconds | Nothing in 8,486 programs |
| After merging 4.9.1, in Chromium: two tabs, a full storage, the Back button in three kinds of storage, one undo for typing | As 4.9.1, except the endless request above. An element that shows `json()` of a store that it does not name is right here and old in 4.9.1 |
| `pnpm fuzz --dev`: published against development build | No difference in 1,700 programs |
| `scripts/fuzz/fuzz.mjs dist --oracle`: missed news, old values | Nothing in 6,863 programs |
| Subscribers that pause, throw or write, 20,000 programs | 0 changes missed of 62,735; 4.7: 467 |
| The same, some of them through a computed value or another store, 20,000 programs | 0 of 62,887; 4.7: 1,522 |
| A server that passes edits on, 3,000 programs (*) | 0 lost, as in 4.7 |
| The models of sync, persist, versions and lists in `formal/protocols`, replayed (*) | Pass, as on main |
| `formal/checkers/repro-history.mjs` | Only the 2 controls; 4.7 has 4 more |
| `formal/checkers/property-tests.mjs` | 19 of 22, as on main. PBT-3 passes now; PBT-12 fails, because it looks inside of the old core |
| The same page as with 4.6, in Chromium, 5,000 random steps (*) | No difference, and fewer drawings in 903 steps |
| Next to 4.6, 24,000 random steps (*) | next is right 1,442 times where 4.6 is old. Once it is the other way around: neither ran the reader, and the value came back |

**All rows that do not say "after merging 4.9.1" are from before that merge** and were not run again. (*) Run on 066e9a14e.

Not checked:

- The model of the core (`LazyCore`): `replay-core.mjs` replays it against `@preact/signals-core`, not against this core. That needs an adapter
- `formal/checkers/trace-validator.mjs` admits 0 of 36 traces, on main too, so it says nothing here

Tests that looked inside of the old core now look from the outside. Deleted, because what they tested is gone:

- `core/store/signal.test.ts`: `createSignal`
- `core/store/state.test.ts`, all but `setState()`: the inside of `state.ts`
- One in `stack-review-repros-2.test.ts`: `"__isProxy" in nested`

## Development hints

The hints of 4.7 are all there, except the one for one object under two keys, which works here. New: a subscriber that writes what it reads, each time it runs, with the name of the key. The core calls `G.hint` for that, and only `dist/index.dev.js` sets it.

Two warnings are only in this repository and reach no app, as in 4.7: `setState()` with a computed key, and values that cannot be saved as JSON.

## Missing

- The docs, the MCP server and the sample apps describe 4.9.1
- An independent review of the merge with 4.9.1. Before that merge, another agent tried to break this branch and found one loss of data, which is fixed, with tests
- Safari and Firefox: nothing here was tried there
- The TLA+ models in `formal/tla` describe the old core. The checks in `formal/` that run against a build are in the table above
- Undo, sync and saving that name items: `claude/moon-items`
