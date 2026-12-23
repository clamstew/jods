# Moonshot: jods rewritten around version numbers

An experiment. It will not be merged. It asks one question: if jods were
written again from nothing, keeping the API people already know, what would
the core look like?

Everything is in this folder. Nothing outside it was changed.

## The idea in one paragraph

The store is your own plain objects, changed in place, behind a thin Proxy.
Every object in the store has one number: the count of the last write that
touched it. A reader (a row on screen, a computed, an effect) keeps a short
list of "the objects I read, and the number each had". To know whether a
reader is out of date, compare numbers. Nothing is subscribed to anything,
so nothing can leak and nothing needs cleaning up. Every write also makes one
small record that names the object it changed (not a path), and undo, saving
and sync are all built from those records. The template helper gives each
list row its own reader, so a change to one row repaints one row.

## Three cores I considered

1. **Read-only snapshots, copy on write.** Every write copies the objects on
   the way to the changed one. Undo and "what changed" become a pointer
   compare. Rejected as my core because every write to a list copies the
   list (slow at 10,000 rows), a handler cannot keep writing to the row it
   holds without a second proxy layer, and one object in two places stops
   being one object. This is the idea the other attempt took, so the two
   can be compared (see below).
2. **A signal for every path, under the Proxy.** This is roughly what 3.x
   grew into. Issues #177 and #305 measured it: first render many times
   slower than Preact, and computeds that are dropped stay subscribed.
   Rejected: the cost is paid per field, whether or not anyone reads it.
3. **Compiled getters and setters, no Proxy.** Fast reads. Rejected: new
   keys and `delete` do not work, arrays cannot be done this way, and
   `Object.keys`, spread and `JSON.stringify` start to surprise people.
4. **Version numbers and write records (chosen).** One number per object,
   checked by the reader. No subscription lists.

Two smaller ideas were tried and dropped: patching the DOM straight from the
write records with no read tracking (wrong as soon as a row reads its
neighbour or outer state), and every object knowing its parent so paths are
free (breaks when one object is in two places; saving and sync now walk the
store instead, which is correct but slow on big stores, see "Where it
loses").

## API next to 3.x

Same names wherever possible. Every difference is listed.

| 3.x | Moonshot | Why |
| --- | --- | --- |
| `store(obj)` copies `obj` | `store(obj)` wraps `obj` and writes go to it | No copy, and `raw(store)` is always plain data |
| `store([..])`, `store(5)` | Throws: "Wrap the array: `store({ items: [...] })`" | One shape to learn |
| `Map`, `Set`, class instances as values | Throw with a message that names the fix | They cannot be saved, synced or undone correctly |
| A store inside a store | Throws | One owner per object |
| `arr[9] = x` past the end, `delete arr[i]` | Throw: lists have no holes | Holes break undo, sync and keyed rows |
| `store.subscribe(fn)` | `effect(fn)` or `onUpdate(store, fn)` | The store has no methods, so no key can clash with your data |
| `onUpdate(store, (next, prev) => ..)` | `onUpdate(store, (state, ops) => ..)` | Building `prev` cost a full copy per write. `ops` says what changed |
| `store.x = computed(() => ..)` | Same, and `computed((s) => ..)` can sit in the first object | A computed is checked when read. It is never subscribed |
| Writing inside a computed | Throws | |
| `json(store)` | Same | |
| `diff(a, b)` | Not here | `ops` covers the use inside the library |
| `batch(store, fn)` from `jods/batch` | `batch(fn)`. The old call still works | A batch can span stores |
| A batch that throws keeps half its writes | All its writes are undone and nobody is told | Hard to misuse |
| `batch(async fn)` | Throws: "Await first, then batch the writes" | |
| `history(store)` from `jods/history` | `undo(store, { limit })` with `back()`, `forward()`, `canBack`, `canForward`, `clear()`, `stop()` | Stores write records, not whole copies. Only your own edits are undone; edits from sync or loading stay |
| `persist(storage, store, opts)` | `persist(store, key, opts)`. The old order still works | One storage entry per top-level key; only changed keys are written; a broken entry blocks saving that key instead of being overwritten |
| `sync(socket, store)` | `sync(store, channel)`. Either order works | Rows are named by `id`, so two people can add, move and edit rows at once |
| `JodsElement` with `build()` and `render()` | `render()` returns `` html`...` ``. No `build()` | Rows keep their DOM without hand-made nodes |
| `static props`, `static shadow`, `.define(tag)` | Same | |
| `` html`...` `` with `.prop`, `@event`, `?bool` | Same | |
| Lists: `reconcileList(parent, items, keyOf, render)` | `each(list, row => html\`..\`)` | The object is the key. No key to forget |
| `list.map(row => html\`..\`)` | Same, matched by position as in 3.4 | |
| `render(container, result)` | Same, plus `mount(container, () => html\`..\`)` which repaints itself | |
| `h()` | Not here | |
| Event handlers | Each event is one batch | One undo step and one repaint per click |
| React, Preact and Remix bindings, zod | Not here | Out of scope |

New names: `each`, `mount`, `effect`, `undo`, `raw`, `listen` (raw write
records), `settled()` (a promise for "the screen is up to date").

## Results

Machine: shared, 4 cores, and busy the whole time (load between 3 and 16).
Numbers are medians. Treat anything within 2x as a tie.

### Size, minified and gzipped (`node bench/build.mjs`)

| | Bytes |
| --- | ---: |
| Moonshot: store, computed, batch, effect | 4,176 |
| Moonshot: store + templates + `each` + `JodsElement` | 8,217 |
| The same with every error message emptied | 7,396 |
| Moonshot: + undo | 8,762 |
| Moonshot: + undo + persist | 9,973 |
| Moonshot: + undo + persist + sync (everything) | 13,082 |
| jods 3.4: store | 7,072 |
| jods 3.4: store + batch + html + element | 11,392 |
| jods 3.4: + history + persist + sync | 18,414 |
| Preact | 4,459 |
| Preact + @preact/signals | 7,942 |

The same small app (a table of rows with five buttons) built four ways:
plain array 7,198 (it still ships the template code), moonshot 7,773,
Preact + signals 8,391, jods 3.4 10,611.

So: smaller than 3.4 everywhere, level with Preact + signals for the same
job, and not smaller than Preact.

### Browser: a table of rows (`node bench/run.mjs`)

Headless Chromium, script time in ms. All four use the same row markup.
"Plain" is a plain array, repainted from the top after every change.
jods 3.4 matches rows by position (its `html` has no keyed lists).

Three rounds while the machine was busy (load 10 to 15), median of the
three:

| 1,000 rows | first render | edit one | swap two | remove one | clear |
| --- | ---: | ---: | ---: | ---: | ---: |
| Moonshot | 9.5 | 0.015 | 0.052 | 0.035 | 5.2 |
| Plain array | 7.6 | 0.230 | 0.233 | 0.265 | 5.9 |
| Preact + signals | 21.2 | 0.015 | 0.767 | 0.555 | 10.6 |
| jods 3.4 | 35.8 | 6.235 | 7.600 | 10.135 | 9.2 |

| 10,000 rows | first render | edit one | swap two | remove one | clear |
| --- | ---: | ---: | ---: | ---: | ---: |
| Moonshot | 64.7 | 0.010 | 1.333 | 0.840 | 55.8 |
| Plain array | 59.2 | 2.465 | 4.205 | 3.170 | 58.8 |
| Preact + signals | 259.5 | 0.020 | 8.748 | 5.865 | 175.6 |
| jods 3.4 | 355.5 | 80.915 | 104.776 | 109.260 | 92.7 |

An earlier run on a quieter machine (load about 3 to 4, before one later
speed-up to first render) gave the same order: at 1,000 rows first render
was moonshot 4.1, plain 3.3, Preact 9.2, jods 3.4 21.8; at 10,000 rows
moonshot 39, plain 56, Preact 110, jods 3.4 273, and moonshot's swap and
remove were 0.24 and 0.30.

### Store only, in Node (`node bench/node.mjs`)

One run at load about 7.

| | jods 3.4 | Moonshot | Preact Signals |
| --- | ---: | ---: | ---: |
| Write, 1 subscriber | 703 ns | 312 ns | 50 ns |
| Read | 70 ns | 48 ns | 17 ns |
| 1,000 rows with a subscriber each, write one | 2.22 ms | 438 ns | 54 ns |
| 1,000 row writes in a batch | 1.34 ms | 269 µs | 66 µs |
| Create 1,000 rows and read each once | 1.02 ms | 300 µs | 135 µs |
| Read a computed over 10,000 rows after an unrelated write | 1.3 µs | 33 µs | 37 µs |
| Read that computed after one row changed | 24.4 ms | 807 µs | 148 µs |
| One write with undo on, 10,000 rows | 12.5 ms | 1.1 µs | no undo |
| Undo that write | 18.8 ms | 1.2 µs | no undo |
| One write with sync on, 10,000 rows | not measured | 146 µs | no sync |

### Lines an app author writes

The keyed todo list from `docs/docs/guides/web-components.md`, copied as it
is, next to the same thing here. Both are in `examples/`.

| | Lines | Characters without spaces |
| --- | ---: | ---: |
| 3.4 (`examples/todo-3.4.js`) | 95 | 1,407 |
| Moonshot (`examples/todo-moonshot.js`) | 70 | 1,057 |

What went away: `build()`, the hand-made `<ul>` and `<li>`,
`reconcileList` with its key function, the inner `render()` call, and
`batch` in the submit handler. `test/browser.mjs` runs the moonshot version
in Chromium and checks that typing keeps focus and a moved row keeps its
node.

### Where it loses

- **Raw signal speed.** A bare Preact signal reads about 3x faster and
  writes about 5x faster. A Proxy costs that much. On screen this did not
  matter, because DOM work is far larger.
- **A row with two readers.** The quick path works when each changed
  object has one reader. Add a computed over all rows that is shown on
  screen and an edit falls back to checking every row: about 0.25 ms at
  10,000 rows instead of 0.01 ms.
- **A computed over a big list** is re-run in full when any row it read
  changes (807 µs above). Preact has the same shape but is 5x faster at it.
  An unrelated write still costs a check of 10,000 numbers (33 µs).
- **Sync and saving on big stores.** To find where a changed object lives,
  they walk the store once per flush: 146 µs per write at 10,000 rows.
- **Not smaller than Preact.** 8.2 KB against 7.9 KB for the same job. About
  0.8 KB of that is error messages, which I would keep.
- **Next to the other attempt (`claude/experimental-v5`).** Its store,
  undo, saving and sync together are about 4.3 KB gzipped and under 1,000
  lines. Mine are about 9.0 KB and 2,500 lines without the templates. It is
  much simpler, and its sync has a start-up handshake for late joiners and
  resends lost messages, which mine does not. It has no renderer of its own
  and repaints from the top. In the same Node run (production mode for
  both): one write to a row among 10,000 was 28 µs there and 1 µs here; one
  write with undo on was 122 µs and 2 µs; write then undo was 5.8 ms and
  2 µs; a write to a small store was 141 ns there and 314 ns here. So it
  wins on size and on small stores, and loses on large lists.

## How it was tested

Run from this folder. Node 22 runs the `.ts` files directly.

| Command | What it does |
| --- | --- |
| `node test/smoke.ts`, `node test/html.test.ts`, `node test/features.test.ts`, `node test/symbol.test.ts` | Hand-written checks, including two tabs over a real `BroadcastChannel` and the wrong-call messages |
| `node test/fuzz-core.ts 400 150` | Random programs against plain objects: held rows while lists move, one object in two places, batches that throw midway, undo and redo |
| `node test/fuzz-dom.ts 300 80` | Random programs, then the DOM must equal a fresh render, and rows must keep their nodes |
| `node test/fuzz-sync.ts 20000 70` | Three peers, random edits and message orders, all must end equal. `MESH=1` drops the relay |
| `node test/browser.mjs <scratch dir>` | The todo example in real Chromium |
| `sh test/mutants.sh <scratch dir>` | Breaks the source 25 ways in a copy and checks the tests notice. All 25 are caught |

The largest runs that passed: 20,000 sync programs at each of seven
lengths up to 150 steps, 8,000 at 300 steps, and 5,000 with no relay.

To run the benchmarks, build 3.4 first (`npx vite build` at the repo root)
and install `preact` and `@preact/signals` in a scratch folder outside the
repo. Then `node bench/build.mjs <out dir> <repo>/dist <scratch>`,
`node bench/run.mjs <out dir> 1000 15` and
`node bench/node.mjs <repo>/dist <scratch>`.

## What is missing

- Sync assumes every peer starts from the same data. No handshake for a
  late joiner, no resend of a lost message, deleted rows are remembered
  forever, and the order of keys inside an object is not synced.
- Lists whose items do not all have a unique `id` are sent whole.
- Writes to an object that is no longer in the store are not synced.
- Saving is synchronous storage only. No IndexedDB.
- No SVG templates, no `key=` for `.map()` lists, no `h()`.
- No React, Preact or Remix bindings, no zod, no `diff`.
- No development and production builds. Every check ships.
- The general reorder moves more nodes than the minimum when many rows
  move at once.
- Each object in a store carries one hidden symbol key. `Object.keys`,
  `JSON.stringify` and reads through the store do not show it; a spread of
  the raw object copies it, and the copy is treated as a new object.

## What surprised me

- **Comparing numbers beat subscribing**, even for "which of 10,000 rows
  changed". The trick is that each object remembers its one reader, so a
  write points straight at the row to repaint. Before that hint, an edit
  cost 0.25 ms at 10,000 rows; after, 0.01 ms.
- **A WeakMap was a fifth of first render.** Adding 1,000 fresh objects to
  a WeakMap cost about 0.8 ms; a symbol key cost about 0.1 ms. Creating
  1,000 rows went from 1.6 ms to 0.3 ms.
- **The first benchmark numbers were wrong in 3.4's favour.** Writing a
  value equal to the old one is skipped, so a loop that wrote `i` twice
  measured nothing. Every write must store a new value.
- **Rolling back a failed batch has to roll back the numbers too.**
  Otherwise every reader repaints for a change that did not happen. The
  random tests found this, and that a deleted key came back at the end of
  the key order.
- **Sync was most of the work and most of the bugs.** The random tests found
  several real faults after the hand-written tests passed. The hardest:
  a newer edit to a field must survive an older replace of its whole row,
  in any arrival order.
- **3.4's `html` has no keyed lists.** The docs reach for `reconcileList`
  and hand-made nodes. That one gap is most of the 25 lines saved.

## What I would do next

1. Give sync the other attempt's handshake and resend. The two designs fit:
   the register tree here, the session layer there.
2. Let each object remember where it lives when it has exactly one place,
   so sync and saving stop walking the store.
3. Split a development build (all checks, full messages) from a production
   build, then see how far under Preact the production one gets.
4. Keep two readers per object before falling back to the full scan.
5. Try the `each` and one-reader ideas inside 3.x. They do not need the
   rest of this rewrite.
