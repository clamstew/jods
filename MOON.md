# next: the base for 5.0

A smaller core with the API of 4.7, less what Clay took out on December 25, `row()`, `store.setState()` and the arguments of `onUpdate()`, and the old names in `jods/history`, which were announced to end with version 5. `jods/batch`, `jods/history`, `jods/persist`, `jods/persist/local` and `jods/sync` run on it. main is merged up to 29584acb1, which is 4.10.0 and its docs (#548).

**The rule: code that is right in 4.7 stays right, except for the things above.** It costs about 1.5 kB, see below.

**Run:** `experiments/lab/README.md` for speed, size and random programs, `npx vitest run` for the tests. The tables below: `NPM_JODS=<4.9.1 from npm>/dist node --expose-gc experiments/lab/check/final.mjs`.

## Size

Against 4.10.0 from npm, on December 25, with the changes of the review. Minified and gzipped, with `size-limit`.

| A page with `store`, `element` and `html` | 4.10.0 | next | |
| --- | ---: | ---: | ---: |
| Nothing else | 9,200 B | 8,222 B | -978 B |
| and `json()` | 10,153 B | 8,943 B | -1,210 B |
| and `jods/persist/local` | 10,191 B | 9,238 B | -953 B |
| and `jods/persist/session` | 9,796 B | 8,839 B | -957 B |
| and `jods/persist/indexeddb` | 10,399 B | 9,453 B | -946 B |
| and `jods/persist` | 13,147 B | 11,984 B | -1,163 B |
| and `jods/history` | 12,671 B | 11,857 B | -814 B |
| and `jods/batch` | 10,070 B | 8,426 B | -1,644 B |
| and `jods/sync` | 13,731 B | 12,466 B | -1,265 B |
| `store()` only, without the page | 4,481 B | 3,244 B | -1,237 B |

4.9.1 is between 0 and 55 B smaller than 4.10.0, and with `jods/persist/indexeddb` 207 B.

`.size-limit.json` has larger numbers for `history`, `persist/local`, `html`, `element`, `stream` and `batch` than on main. There each file is measured alone, and here each of them brings the core along. In an app with a store the core is there once.

## Speed and memory against 4.9.1

Measured on December 25, on 73f558ebf.

The machine did nothing else. Middle of 3 to 12 runs that took turns, in Node, if nothing else is said. The scripts are `experiments/lab/check/final.mjs`, `experiments/lab/check/listeners.mjs` and `bench/store.mjs`.

**Compare only within a table.** This machine is about half as fast as the one that measured 676d967d6 on the same day, for 4.9.1 too.

| Better | 4.9.1 | next |
| --- | ---: | ---: |
| Memory for a row on the page | 1,746 B | 494 B |
| Memory for a small store | 3,878 B | 928 B |
| Memory for a row of a list that was read | 1,028 B | 411 B |
| Memory for an element | 720 B | 602 B |
| 1,000 elements that read one key: first drawing | 12.7 ms | 10.2 ms |
| A write to that key | 3.4 ms | 2.0 ms |
| `json()` after an edit, 1,000 rows | 0.23 ms | 0.075 ms |
| One write, 100 subscribers that read another key | 2.1 us | 0.8 us |
| The same with 1,000 | 13 us | 0.5 us |
| `jods/persist`, 1,000 rows, one row changed, with its save | 0.33 ms | 0.24 ms |
| `subscribe(() => JSON.stringify(store))`, 1,000 rows, one write | 0.29 ms | 0.08 ms |
| `onUpdate(store, () => json(store))`, 1,000 rows, one row changed | 0.13 ms | 0.07 ms |
| `batch()` with 3 writes, 1 subscriber | 1.8 us | 1.2 us |
| One object in two places (#460): wrong of 6,000 random programs | 4,586 | 0 |

| The same, or the runs overlap | 4.9.1 | next |
| --- | ---: | ---: |
| One write, 100 subscribers that read the key (#487) | 27 us | 26 us |
| `jods/history`, one row changed | 0.15 ms | 0.15 ms |
| `jods/persist/local`, 1,000 rows, one row changed, with its save | 1.2 ms | 1.3 ms |
| `jods/sync`, a write | 2.2 us | 2.2 us |
| First `subscribe()` to a list of 1,000 | 0.28 ms | 0.30 ms |

| Worse | 4.9.1 | next |
| --- | ---: | ---: |
| The first write to an object under another key, once, when someone reads only a list of 1,000 | 0.03 ms | 0.44 ms |
| **The same with a list of 10,000** | 0.01 ms | 5.0 ms |
| 1,000 writes to one key in a `batch()` | 0.13 ms | 0.17 ms |
| `subscribe(() => json(store))`, 1,000 rows, a write to another key | 3.8 us | 5.7 us |
| `json()` after another key changed, 10,000 rows next to it | 0.6 us | 2.4 us |
| A subscriber that reads 1,000 rows, after one edit | 0.32 ms | 0.39 ms |
| A subscriber that reads only the length of a list, after one edit | 1.3 us | 2.3 us |
| 1,000 subscribers with a key each of one object, one write | 0.82 ms | 0.99 ms |
| A write that nobody hears | 0.9 us | 1.3 us |
| 1,000 subscribers of one key, and one more that reads another key after each write (***) | 8.5 us | 10.8 us |
| A write four levels deep | 1.4 us | 2.0 us |

(***) Measured after the changes of the review, three times. When others read those keys too, both need the same.

`bench/store.mjs` finds that a small store, a write and a computed value cost about a fifth less here, and `listeners.mjs` that a write costs about half more. The two do it in different ways, and both are about a millionth of a second. What a person could notice is only the list of 10,000, and that once.

**The list of 10,000:** an object may be in the list and under another key too (#460), and only a look at the list can tell. It is needed once for a list, and not at all when all who listen to it listen to the whole store too, as `persist`, `history`, `sync` and `onUpdate()` do: then it is 0.06 ms. A write to another store still needs the look.

**Found by this measurement, and fixed: `json(store)` in a listener.** Until 676d967d6, who called `json(store)` in a subscriber, an element or a computed value noted each value in it. With 1,000 rows each write then took 1.7 ms, also a write to another key, and 4.9.1 needs 2.5 us. `jods/persist` works like that. It was so from the start of this branch and no test had measured it. Now `json()` notes the store as a whole, and what computed values and getters in it read. It costs 8 B on a page and about 90 B with `json()`. `experiments/lab/check/json.mjs` compares it with a slow and simple copy: 0 wrong of 80,882 random programs.

### What merging 4.9 took

- **`jods/persist/local`** has the logic of 4.9 for two tabs (#501). To keep subscribers quiet while values go in, 4.9.1 uses two private fields of the old core. Here it is `open(store)` and `close()` of the new one, as in a batch
- **`jods/persist`** no longer reads computed values to leave them out afterwards. Here one that throws made `persist()` throw. In 4.9.1 it does not
- The hint for two stores with the same key (#510) reads with `untracked()`
- All else in the core that 4.9 changed were comments, types, and the end of a batch (#528), which works in another way here

### Drawing

A table of 1,000 rows in Chromium 159. 21 rounds on December 25, on 73f558ebf, on a machine that did nothing else. Middle, and in brackets the lowest and the highest. Raw numbers: `bench/next.json`.

| Milliseconds | 4.9.1 | next | Preact with signals |
| --- | ---: | ---: | ---: |
| Draw 1,000 rows | 51.8 (35.5-63) | 39.4 (34.4-49.7) | 42.1 (34.4-56.2) |
| Edit one row | 7.1 (5.4-9.9) | 5.3 (4.3-6.8) | 3.6 (2.9-6.6) |
| Edit each tenth row | 28 (21.7-33.8) | 23.7 (17.3-32) | 21.5 (16.2-26.3) |
| Select a row | 4.1 (2.7-5.2) | 1.9 (1.3-2.3) | 1.2 (1.1-1.6) |
| Swap two rows | 8.1 (6.5-10.5) | 6.9 (5.4-13.7) | 6.4 (5-8.1) |
| Turn the list around | 47.9 (37-68) | 42.9 (35.1-62.2) | 46.6 (35.7-68.1) |
| Remove a row | 8.6 (7.2-10.7) | 5.9 (5-9.5) | 5.2 (4.1-7.8) |
| Add 1,000 rows | 75.7 (56.6-104) | 58.2 (49.2-84.9) | 61.1 (50.7-81.2) |
| JavaScript memory for 1,000 rows, with the data | 2,268 kB | 786 kB | 4,129 kB |
| Memory of the elements | 8,287 kB | 7,979 kB | 7,919 kB |
| Code of the page | 9,525 B | 8,524 B | 8,562 B |

Read it with the ranges: where they overlap a lot, there is no difference to speak of. This machine is about half as fast as the one before. There, on 676d967d6, the order was the same: draw 27.3, 23.2 and 28.1 ms, edit 2.9, 2.2 and 1.4, select 1.4, 0.8 and 0.5, remove 3.8, 2.8 and 2.2.

- **Faster than 4.9.1:** edit one row, select, remove. Drawing and adding 1,000 rows and each tenth row in the middle, but the ranges overlap
- **Only as fast as 4.9.1:** swap, turn the list around
- **Slower than Preact with signals:** edit one row (1.7 ms), select (0.7 ms), and the middle for remove (0.7 ms). The rest overlaps
- **Smaller than both:** the page, by 38 B against Preact with signals, and the memory

#### Why there is no `row()`

It was here until December 25: a function from `jods/html` that draws one row alone. An edit in 1,000 rows then took 1.6 instead of 2.2 ms. It cost a slower select (1.0 instead of 0.8 ms), a slower remove (3.6 instead of 2.8), 319 kB more memory for 1,000 rows, about 450 B of code, and a second way to write a list. No way was found to make it a clear win. Clay took it out. The code is in e.g. ced8d4084, and the numbers of then in the history of this file.

#### Why edit and select take longer than in Preact with signals

There, each label is a signal of its own, so an edit writes one text. Here the element runs again and makes and compares all 1,000 rows, which is 1.4 instead of 0.2 ms. In the profile of an edit about 0.4 ms go to running the row function, 0.65 to comparing the values of each row (`set`, `update`, `content`, `flat`), 0.45 to noting what is read (`get`, `read`, `skip`, `relink`), and the garbage collector needs 0.4 instead of 0.25. Another 0.25 ms are in the call itself: `rows.find()` goes through the store for each row it looks at. Select has the same full drawing, but Preact has to ask 1,000 computed values there, so it is only 0.4 ms ahead. The profile counts the profiler's own cost too, so its parts add up to more than the times above.

#### The first change on a new page

This is what a visitor feels. A second machine that did nothing else changed each tenth row, 15 rounds taking turns. Middle, in ms:

| | 4.7.1 | next | Preact with signals |
| --- | ---: | ---: | ---: |
| The first change, all of it | 19.6 | 19.5 | 13.3 |
| of that, drawing | 5.2 | 5.0 | 0.4 |
| Layout, any change | 13.9 | 13.2 | 13.7 |

Later, "next" draws the same change in 1.6 ms. **Why the first one is slow:** the browser has not optimised the code yet, and here that code goes over all 1,000 rows. When the code had run before, the first change of a new list was drawn in 1.7 instead of 7.0 ms (another, busy machine, one row edited, 9 rounds).

**Correction:** this page said that the layout takes 20 to 22 ms with jods and 16 to 17 with Preact when a column gets wider. That is not so. The second machine found no difference in layout: a second copy of Preact took 13.2, and all ranges overlap.

To measure again, on a machine that does nothing else:

```bash
pnpm build && CHROME=<path of Chromium> node bench/run.mjs 21 --next   # about 6 minutes, writes bench/next.json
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
| Reads another store as a whole, with `json()`, `JSON.stringify()` or `getState()` | Hears of its own store only | The same. Single keys of the other store wake it, there and here (`other-store.test.ts`) |
| A store inside a store, written by its own name | The outer one's subscribers hear nothing | They hear. So one that reads `json(inner)` and later writes to `inner` hears of its own write, and can go on without an end |
| Order, when several stores are read | Those of the written store last | The order in which they subscribed. After a write inside of an object, those of that store first |
| Order, after a `batch()` that wrote several keys | Who reads the key written first comes first | The order in which they subscribed |
| Asks for the list of keys, for example `Object.keys(store)`, and a batch writes keys that were there | Does not run | Runs once |
| Undo to a step where a computed value was deleted, or defined twice | The deleted one comes back, or the older one | Stays deleted, or the newer one |
| `undo()` after `history.destroy()` | Readers of `canUndo` hear nothing | They hear |
| `history.destroy()` in a subscriber, while `jods/persist/local` takes over what another tab saved | The values arrive one by one, so the history does not have that step | They arrive together, and it has the whole step (`other-tab.test.ts`) |
| **Gone, decided by Clay** | | |
| `onUpdate(store, (state, previous) => ...)`, the same with `subscribe()` | The state after and before | No arguments. Read from the store; to compare, keep the last `json()`. TypeScript says so, a development build too, and `state.count` throws at the first run |
| `store.setState({ ... })` | Writes several keys in one step, not those of computed values | `batch(store, () => Object.assign(store, { ... }))`, or just write the keys. A computed value without a setter throws there, as it does with `=` |
| `back()`, `forward()`, `canBack` and `canForward` in `jods/history` | Old names, "until version 5" since 4.6 | Gone. `undo()`, `redo()`, `canUndo` and `canRedo` |
| **Computed values** | | |
| With a setter, in a batch | Set at the end | Set at once |
| One that throws, in `json()` | The second `json()` does not throw | Throws until something changes |
| Read each other through `json(store)` | Can stay old | Right |
| **Elements** | | |
| `json(store)` or `getState()` in `render()` | Not followed, so it goes stale | Followed |
| `key` on an element inside of a template | Stays as an attribute | No attribute; a new key makes a new element |
| `<textarea value=${text}>` | An attribute, so the field stays empty | Its text, and it follows until someone types |
| `<textarea>${text}</textarea>` | Shows a marker, not the text | Stays empty |
| Rows with custom elements | Made and connected one by one | All made, then connected |
| **Two versions on one page** | | |
| `batch(store)` with a store of the other version | Works from 4.5 on | Throws "batch expects a jods store root" |
| `store.__isProxy`, `store.__raw`, `Symbol(jods.sc)` in `Reflect.ownKeys(store)` | There, not documented | Gone |

The docs say so, in all languages. [Upgrading](docs/docs/upgrading.md) has what an app can really meet.

## Done

- A field next to a hole of the outermost template stays when the first content of the hole leaves (`first-hole.test.ts`)
- `subscribe(st => st.a + other.total)` hears of `a`. The same with a key of another store, which 4.6 misses (`subscribe-other-store.test.ts`)
- A subscriber that read nothing for a while hears of objects that were replaced meanwhile. Without this, `jods/sync` lost a new key in 1 of 300 random sessions (`subscribe-pause.test.ts`)
- A handler that writes a text and then a part of it corrects the field (`write-and-back.test.ts`)
- An element with `onrender()` and a computed value is not drawn for a write that does not change what it shows
- `json()` has the order of the keys of now
- Two copies of jods on one page (one by `import`, one by `require`) work together: they share one counter, `globalThis[Symbol.for("jods.5")]` (`two-copies.test.ts`)
- What someone types into a field is one undo step (#473)
- A store inside a store (#444). One object under two keys works, so the hint of #469 is not needed here and is not in
- A write to one key does not ask those who read only other keys of the same object. 100 of them made a write 7 times slower before (`other-keys.test.ts`)
- The first write under another key does not look through a long list when all who listen to the list listen to the whole store too, as `persist`, `history`, `sync` and an `onUpdate()` that reads nothing do
- Main's fix #499 is not needed here: its tests passed without a change
- History has no hooks in the store. Reading `canUndo` first records what was written

## Decided by Clay on December 25

- **There will be a 5.0,** for its size and its memory
- **`row()` is out,** see above
- **A subscriber that takes another store as a whole hears only of its own store,** as in 4.9.1. Until then, one that saved two stores with `json()` and wrote the time into the second one sent requests without an end. Elements and computed values follow all stores that they read, so an element here never shows old values of another store (#443, #505)
- **`store.setState()` and the arguments of `onUpdate()` are out.** That is 488 B of a store, 499 B of all of `jods`, and 466 B of a page
- **A write asks only those who read that key,** Grokbot's idea. His index was there for each object and made the memory of a row twice as large (574 to 1,216 B). Here an object has one only with 10 listeners or more, and only until one of them reads something else

## Open for Clay

- **Is the rest of the rule worth its bytes?** The table above says what each part costs. Without 1 to 4 the page is at most about 670 B smaller. For 4 it would be less: running them after the write needs a queue, which is not in the 176 B
- The subscribers of a store hear of changes in a store inside it, also when made by its own name
- `json(store)` in `render()` is a normal read, so it does not go stale
- `jods/remix` and `jods/react-router` in 5.0 (#453)

## Tests

All 2,887 pass with 4.10.0 and the changes of the review, 4 are skipped, on the build of `pnpm build`. In CI also those of `packages/mcp`, the models in `formal/protocols` and the build of the docs. Types, lint and the checks of the package pass. `knip` names the same files as on main when `packages/mcp` is not installed, and `AGENTS.d.ts`.

| More checks | Result |
| --- | --- |
| After the review, with 4.10.0: `scripts/fuzz/fuzz.mjs dist --oracle` | Nothing in 5,380 programs |
| The same: `experiments/lab/check/json.mjs` | Nothing in 42,462 programs |
| The same, in Chromium: two tabs, a full storage, the Back button, one undo for typing, saving two stores and then writing the time into the second one | As 4.9.1. The last one ends after one request |
| `formal/checkers/repro-bugs.mjs` (**) | Only CE-7, which the docs describe: a `batch()` that throws keeps what was written before |
| After merging 4.9.1 and the fix of `json()`: `scripts/fuzz/fuzz.mjs dist --oracle` | Nothing in 11,540 programs |
| The same: `experiments/lab/check/json.mjs`, `json()` and what a listener of it hears against a slow, simple copy | Nothing in 80,882 programs. Three lines broken on purpose were all found |
| After merging 4.9.1, in Chromium: two tabs, a full storage, the Back button in three kinds of storage, one undo for typing | As 4.9.1, except an endless request, which is gone now. An element that shows `json()` of a store that it does not name is right here and old in 4.9.1 |
| `pnpm fuzz --dev`: published against development build | No difference in 1,700 programs |
| `scripts/fuzz/fuzz.mjs dist --oracle`: missed news, old values | Nothing in 6,863 programs |
| Subscribers that pause, throw or write, 20,000 programs | 0 changes missed of 62,735; 4.7: 467 |
| The same, some of them through a computed value or another store, 20,000 programs | 0 of 62,887; 4.7: 1,522 |
| A server that passes edits on, 3,000 programs (*) | 0 lost, as in 4.7 |
| The models of sync, persist, versions and lists in `formal/protocols`, replayed (*) | Pass, as on main |
| `formal/checkers/repro-history.mjs` (**) | HIST-2 and HIST-6, which 4.9.1 has too. It has 4 more: HIST-3, 4, 5 and 7 |
| `formal/checkers/property-tests.mjs` (**) | 24 of 27. PBT-H3 and PBT-H4 fail on main too, and PBT-12 looks inside of the old core. PBT-3 passes now |
| The same page as with 4.6, in Chromium, 5,000 random steps (*) | No difference, and fewer drawings in 903 steps |
| Next to 4.6, 24,000 random steps (*) | next is right 1,442 times where 4.6 is old. Once it is the other way around: neither ran the reader, and the value came back |

**All rows that do not say "after merging 4.9.1" are from before that merge** and were not run again. (*) Run on 066e9a14e. (**) Run with 4.10.0, or just before it was merged.

Not checked:

- The model of the core (`LazyCore`): `replay-core.mjs` replays it against `@preact/signals-core`, not against this core. That needs an adapter
- `formal/checkers/trace-validator.mjs` only works with `TLA2TOOLS_JAR` set. With what Clay decided it admits 33 of 36 traces, and 4.9.1 all 36. The models describe 4.9.1 with its known bugs, and these three are gone here: an empty batch tells nobody (S5, CE-6), undo does not bring back a computed value that was deleted (H8, HIST-3), and of two definitions at the same step it takes the newer one (H13, HIST-4). [Grokbot](https://github.com/clamstew/jods/pull/530#issuecomment-8070531553) had 32 of 36 before

Tests that looked inside of the old core now look from the outside. Deleted, because what they tested is gone:

- `core/store/signal.test.ts`: `createSignal`
- `core/store/state.test.ts`: the inside of `state.ts`, and `setState()`
- What only checked `previous`, or what `setState()` returned and warned about. The other tests that used one of the two read the store now, or use `src/__tests__/helpers/follow.ts`, which gives the state after and before. `setstate-*.test.ts` are now `assign-*.test.ts`: `history` still writes that way
- One in `stack-review-repros-2.test.ts`: `"__isProxy" in nested`

## Development hints

The hints of 4.7 are all there, except the one for one object under two keys, which works here. New: a subscriber that writes what it reads, each time it runs, with the name of the key. The core calls `G.hint` for that, and only `dist/index.dev.js` sets it.

New: `onUpdate()` with a function that takes arguments.

One warning is only in this repository and reaches no app, as in 4.7: values that cannot be saved as JSON.

## What the review of December 25 found

Another agent tried to break what Clay decided, on 73f558ebf, with its own programs. All of it is fixed, with tests (`in-a-subscriber.test.ts`, `svg-text.test.ts`):

- `undo()` called every `set` of the store, also when its value was the same. One that throws stopped the keys after it. It came with the end of `setState()`
- `undo()` in a subscriber that reads a key went one step too far, and `clear()` kept one step too many. This was older. In 3,000 random programs (`experiments/lab/check/undo.mjs`), 1,089 were different from 4.9.1. Now 18 are. In 17 of them one subscriber calls `undo()` and another `redo()` or the like, so they work against each other: both versions go back and forth and stop at another place. In the last one two subscribers come in another order after a `batch()`, see the table above
- An object with 100 readers of its keys, and 10,000 keys written, kept 12 MB for the list of who reads what
- `<svg><title>${text}</title></svg>` showed nothing. The author of the docs found this

No fault, by its report: 7,500 random programs with and without that list, 3,000 with `undo()` against 4.9.1, and 10 kinds of subscribers with 27 ways to read another store. With the list, elements that write in `onrender()` can draw in another order. None was old at the end.

## What Grokbot found on December 25

- **Fixed:** a computed value that throws a text and later returns the same text. Its readers missed that. 4.9.1 does not
- **As in 4.9.1, tried on both:** a `beginBatch(b)` that nobody ends when `batch(a)` throws keeps `b` quiet until `commitBatch()`. Who changes a copy from `json()` changes what the next `json()` gives. `JSON.stringify(store)` has no computed values
- **Tried, works:** an object that moves from one key to another
- **Their advice, done:** drop `row()`; keep subscribers to their own store; ask only who read the key
- **Their advice, open:** freeze the copies of `json()` in development; model the read log in TLA+

## Missing

- The sample apps use 4.x
- `jods/html/hydrate` has its own copy of the 4.x drawing code (`src/html/runtime.ts`). It works here, but it does not have what is new in `src/html/index.ts`, and a page that uses both pays for both
- An independent review of the merge with 4.9.1 as a whole. Grokbot has read `engine.ts` and `persist/local.ts` as of 9dbcbddb7. Before that merge, another agent tried to break this branch and found one loss of data, which is fixed, with tests
- Safari and Firefox: nothing here was tried there
- The TLA+ models in `formal/tla` describe the old core. The checks in `formal/` that run against a build are in the table above
- Undo, sync and saving that name items: `claude/moon-items`
