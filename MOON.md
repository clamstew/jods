# next: the base for 5.0

The small core (`claude/moon-five`), the edit form with `value=` and `key` (`claude/moon-edit-core`), `onrender()` of 4.6, and rows that are drawn alone with `row()`. The page with a table has 7,236 B; with 4.6.0 it has 9,558.

**Run:** `experiments/lab/README.md`. Many writes at once: `cd experiments/lab/check && node build.mjs && node burst.mjs`. Row functions: `node rowfn.mjs`, and `ROW=1 node rowfn.mjs`.

## Done

- A field next to a hole of the outermost template stays when the first content of the hole leaves (`first-hole.test.ts`)
- `subscribe(st => st.a + other.total)` hears of `a`. The same with a key of another store, which 4.6 misses (`subscribe-other-store.test.ts`)
- `json()` has the order of the keys of now
- No warning from `setState()` for a computed value with a setter
- An element with `onrender()` and a computed value is not drawn for a write that does not change what it shows
- A handler that writes a text and then a part of it corrects the field (`write-and-back.test.ts`). The store is as before then, but the page is not
- During `batch()` the readers hear once, at the end

## Decisions

- **`row()`, not a guess.** `.map(line)` always draws all rows, so code that is right in 4.6 stays right. `const line = row((todo) => html...)` from `jods/html` draws rows alone. Its function may use its item, the index and stores; development names one that uses something else. It adds 710 B, only to an app that uses it, and one label costs 0.01 instead of 0.65 ms. The name is open.
- Undo, sync and saving that name items are not in it: `claude/moon-items`

## Missing

- `batch`, history, persist and sync on this core
- The hints for developers of 4.6, types (`@ts-nocheck`)
- Slower than 4.6: 1,000 elements that all read one key (1.94 ms, 4.6: 1.41, measured before `row()`)
