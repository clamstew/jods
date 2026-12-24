# next: the base for 5.0

A smaller core with the API of 4.6. `jods/batch`, `jods/history`, `jods/persist`, `jods/persist/local` and `jods/sync` run on it. main is merged up to #469.

**Run:** `experiments/lab/README.md` for speed, size and random programs. `npx vitest run` for the tests.

| | 4.6 | next |
| --- | ---: | ---: |
| Page with a table, all code | 9,558 B | 7,409 B |
| The same with `row()` | | 8,122 B |
| `jods/history`, added to a page | 2,826 B | about 2,590 B |
| `jods/sync`, added | 4,810 B | 4,250 B |
| `jods/persist`, added | 3,879 B | 3,351 B |
| `jods/batch`, added | 855 B | 55 B |
| `json()` after an edit, 1,000 rows | 0.20 ms | **0.42 ms** |
| A write with history, 1,000 rows | 0.23 ms | 0.20 ms |

Tests of main: 2,389 of 2,510 pass, one of the others only needs a build.

## Done

- A field next to a hole of the outermost template stays when the first content of the hole leaves (`first-hole.test.ts`)
- `subscribe(st => st.a + other.total)` hears of `a`. The same with a key of another store, which 4.6 misses (`subscribe-other-store.test.ts`)
- A subscriber that read nothing for a while hears of objects that were replaced meanwhile. Without this, `jods/sync` lost a new key in 1 of 300 random sessions (`subscribe-pause.test.ts`)
- A handler that writes a text and then a part of it corrects the field (`write-and-back.test.ts`)
- An element with `onrender()` and a computed value is not drawn for a write that does not change what it shows
- `json()` has the order of the keys of now. No warning from `setState()` for a computed value with a setter
- During `batch()` the readers hear once, at the end
- A store inside a store (#444). One object under two keys works, so the hint of #469 is not needed here and is not in
- History has no hooks in the store. Reading `canUndo` first records what was written

## Decisions, open for Clay

- **`row()`, not a guess.** `.map(line)` always draws all rows, so code that is right in 4.6 stays right. `const line = row((todo) => html...)` from `jods/html` draws rows alone: one label costs about 0.02 instead of 0.7 ms. Its function may use its item, the index and stores; development names one that uses something else. The name is open.
- **`batch()` holds the subscribers of all stores**, not only of the store it is given. 4.6 lets the others run in between
- **Subscribers run one after another.** If one writes, others hear when it is done. In 4.6 they run inside of that write, so a subscriber could read right after its write what another one makes of it
- **A subscriber that changes what it reads** runs again until nothing changes, at most 100 times with an error. 4.6 stops after the second time, so a counter in a subscriber (`s.runs = s.runs + 1`) goes up by 2 there and by 99 here
- **Finer updates.** Who reads only `s.items` hears when the list is replaced, not when something in it changes. In 4.6 it hears of both. Code that only takes the list and reads it later, for example after a timeout, would miss changes
- `previous` in a subscriber has the old values of the root keys. Nested objects in it are the live ones, also in a batch
- The subscribers of a store hear of changes in a store inside it, also when made by its own name
- Two jods versions on one page: `batch()` does not take a store of the other version
- `json(store)` in `render()` is a normal read, so it does not go stale

## Tests that fail

| Where | How many | Why |
| --- | ---: | --- |
| core | 66 | mostly the inside of the old core (signals, tombstones, dirty marks), and the decisions above |
| batch | 28 | one batch for all stores 11 or so, `previous` 6 or so, two versions 11 |
| element | 12 | the inside, and counts of a component that writes while it draws |
| history | 4 | three look at a list of readers that is gone; after `destroy()` a reader still hears of `undo()` |
| docs, hints | 5 | limits of 4.6 that are gone, and the inside |
| html, persist, sync | 5 | order of subscribers, `key` on inner elements, one that counts calls of `Object.keys` |
| types | 1 | needs a build |

## Missing

- An independent check of history, persist and sync on this core
- `json()` takes twice as long as in 4.6 after an edit
- Types in the engine, `json`, `html` and `element` (`@ts-nocheck`), and the real build of the package
- The files of the old core are still there, 64 kB of source that only tests import
- Undo, sync and saving that name items: `claude/moon-items`
