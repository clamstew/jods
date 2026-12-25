# next: the base for 5.0

A smaller core with the API of 4.7. `jods/batch`, `jods/history`, `jods/persist`, `jods/persist/local` and `jods/sync` run on it. main is merged up to 4.8.0.

**The rule: code that is right in 4.7 stays right.** It costs about 1.5 kB, see below.

**Run:** `experiments/lab/README.md` for speed, size and random programs, `npx vitest run` for the tests. The tables below: `NPM_JODS=<4.7.1 from npm>/dist node --expose-gc experiments/lab/check/final.mjs`.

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

These are from December 24 and against 4.6.0. Later changes to the core can have moved them:

| | 4.6.0 | next |
| --- | ---: | ---: |
| First drawing of 1,000 rows | 8.29 ms | 4.55 ms |
| Edit one row of 1,000 | 1.02 ms | 0.61 ms, with `row()` 0.01 |
| A write with history, 1,000 rows | 0.09 ms | 0.10 ms |

To measure again, on a machine that does nothing else: 4.7.1 from npm, this build, this build with `row()`, and Preact with signals, in all tests of the page, and memory.

```bash
pnpm build && CHROME=<path of Chromium> node bench/run.mjs 21 --next   # writes bench/next.json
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

- **Is the rule worth its bytes?** The table above says what each part costs. Without 1 to 4 the page is at most about 670 B smaller. For 4 it would be less: running them after the write needs a queue, which is not in the 176 B
- **`row()`, not a guess.** `.map(line)` always draws all rows, so code that is right in 4.6 stays right. `const line = row((todo) => html...)` from `jods/html` draws rows alone: one label costs about 0.01 instead of 0.6 ms. Its function may use its item, the index, the list and stores; development names one that uses something else. The name is open.
- The subscribers of a store hear of changes in a store inside it, also when made by its own name
- `json(store)` in `render()` is a normal read, so it does not go stale

## Tests

All 2,642 pass, and the 310 of `packages/mcp`, on the build of `pnpm build`. Types, lint and the checks of the package pass. `knip` names the same files as on main when `packages/mcp` is not installed, and `AGENTS.d.ts`.

| More checks | Result |
| --- | --- |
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

(*) Run on 066e9a14e. After it only tests, docs and the version changed.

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

- The docs, the MCP server and the sample apps still describe 4.7
- The TLA+ models in `formal/tla` describe the old core. The checks in `formal/` that run against a build are in the table above
- Undo, sync and saving that name items: `claude/moon-items`
