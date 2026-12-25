# next: the base for 5.0

A smaller core with the API of 4.7. `jods/batch`, `jods/history`, `jods/persist`, `jods/persist/local` and `jods/sync` run on it. main is merged up to 4.7.1.

**The rule: code that is right in 4.6 stays right.** It costs about 1 kB, see below.

**Run:** `experiments/lab/README.md` for speed, size and random programs. `npx vitest run` for the tests. The table below: `NPM_JODS=<4.6.0 from npm>/dist node experiments/lab/check/final.mjs`.

## Against 4.6.0 from npm

Bytes are minified and gzipped. Times are the middle of many runs, in Chromium.

| Better | 4.6.0 | next |
| --- | ---: | ---: |
| Page with a table, all code | 9,516 B | 8,384 B |
| `store()` only | 4,500 B | 3,161 B |
| First drawing of 1,000 rows | 8.29 ms | 4.55 ms |
| Edit one row of 1,000 | 1.02 ms | 0.61 ms, with `row()` 0.01 |
| Memory for a row on the page | 1,746 B | 463 B |
| 1,000 elements that read one key: first drawing | 7.5 ms | 6.3 ms |
| A write to that key | 1.95 ms | 1.43 ms |
| `json()` after an edit, 1,000 rows | 0.12 ms | 0.075 ms |
| One object in two places (#460): wrong of 6,000 random programs | 4,586 | 0 |

| Worse | 4.6.0 | next |
| --- | ---: | ---: |
| A subscriber that reads 1,000 rows, after one edit | 0.17 ms | 0.26 ms |
| First `subscribe()` to a list of 1,000, once | 0.20 ms | 0.52 ms |
| 1,000 subscribers with a key each of one object, one write | 0.57 ms | 0.79 ms |
| A write to a key that none of 1,000 elements reads | 0.0007 ms | 0.0036 ms |
| A write with history, 1,000 rows | 0.09 ms | 0.10 ms |
| `jods/history`, added to a page (next has #473, 4.6.0 does not) | 2,961 B | 3,111 B |
| `jods/persist`, added | 3,516 B | 3,611 B |
| `jods/sync`, added | 4,470 B | 4,511 B |

The programs for #460 are new and harder than those in the issue, so do not compare 4,586 with the numbers there.

## What the rule costs

Each part was taken out alone and the page weighed again (8,103 B with `store`, `element` and `html`). The parts overlap, so they do not add up exactly to the difference to the smaller core of before (7,409 B for the table page).

| Rule of 4.6 | Bytes | Without it, an app would see |
| --- | ---: | --- |
| 1. Who read `s.items` hears of every change inside | 310, and 55 more so that every reader hears `push()` and `sort()` | Code that takes the list and reads it later, for example in a timer, misses changes |
| 2. A subscriber that changes what it reads runs twice, then stops | 17 | It runs once, and does not see its own change |
| 3. `batch(a)` holds only the subscribers of `a` | 86 | Subscribers of `b` hear at the end of the batch too |
| 3b. After a batch, a subscriber also runs for a value that was written and is the same again | 22 | One run less |
| 4. Subscribers run inside of the write | 176 | A subscriber that writes, and then reads what another one makes of it, gets the old value |
| Two copies of jods on one page | 13 | Computed values, `batch()` and elements of the other copy show old values |

`jods/batch` itself went from 55 to 314 B, mostly for `previous`: the values from before the batch, nested ones too.

## What a 4.7 app can still notice

Code that is right in 4.7 should stay right. These are the differences the tests of main and random programs showed. Each has a test here, or the test of main was changed and says so.

| Where | 4.7 | next |
| --- | --- | --- |
| **Subscribers** | | |
| The same function given to `subscribe()` twice | One subscription; one `stop()` ends both | Two, each with its own `stop()` |
| Reads only a computed value, and that stays the same | Runs | Does not run |
| Calls `json(store)` | Hears of plain keys | Hears of what the computed values in it read, too |
| A store inside a store, written by its own name | The outer one's subscribers hear nothing | They hear |
| Order, when several stores are read | Those of the written store last | The order in which they subscribed |
| `previous` in a batch with nested writes | Can have new values | The values from before the batch |
| `undo()` after `history.destroy()` | Readers of `canUndo` hear nothing | They hear |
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
- History has no hooks in the store. Reading `canUndo` first records what was written

## Decisions, open for Clay

- **Is the rule worth its bytes?** The table above says what each part costs. Without 1 to 4 the page is at most about 670 B smaller. For 4 it would be less: running them after the write needs a queue, which is not in the 176 B
- **`row()`, not a guess.** `.map(line)` always draws all rows, so code that is right in 4.6 stays right. `const line = row((todo) => html...)` from `jods/html` draws rows alone: one label costs about 0.01 instead of 0.6 ms. Its function may use its item, the index, the list and stores; development names one that uses something else. The name is open.
- The subscribers of a store hear of changes in a store inside it, also when made by its own name
- `json(store)` in `render()` is a normal read, so it does not go stale

## Tests

@@TESTS@@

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
