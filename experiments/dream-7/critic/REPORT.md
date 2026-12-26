# Critic: should the `objects` prototype become the core of 7.0?

## Verdict
**No, not this one.** Three reasons, the strongest first.

1. **The idea itself saves almost nothing.** I put "follow each key" back into a copy of the prototype. It costs **85 B** in the packing app (133 B without my other repairs). So "one node for each object" is not why the prototype is small. It is small because it leaves things out, and because its undo is written in a simpler way.
2. **The idea breaks pages.** A field loses typed text because a clock ticks in the same object. The focus jumps. The example for loading data in our own FAQ asks the server 186 times in a second instead of 2 times in all.
3. **It loses data today.** Everyone who updates from jods 5 sees an empty app, and the first change overwrites all that was saved, without a backup. The app in `USAGE.md` shows the code of a function in the place of "1 left".

**What is true in it:** a complete version is still clearly smaller than jods 5. Packing is about 9.4 kB in my copy with per-key tracking, not 6.95, against 14.2 kB. That is worth a second try, but with another idea in the middle.

## 1. Where they differ
53 small programs in `p/`. `NODE_PATH=$(npm root -g) node run.cjs 13` runs number 13 in Chromium with both libraries, all results are in `results.json`. "After repair": what my copy shows. **ok** = right with one node per object too, **K** = only right when single keys are followed.

### (a) Loses data, shows something old, or hangs

| Program (`p/`) | Prototype | jods 5 | A person notices | After repair |
| --- | --- | --- | --- | --- |
| 02 data saved by jods 5, then update | **All data gone, no backup.** Another format is stored | Kept | Everyone, once | ok |
| 03, 44 the app gets a new key with a start value | Key is `undefined`, page empty | Start value is there | Yes, all old users | ok |
| 35 an old and a new version open in two tabs, 04 `validate` says no | What was written in the new tab, or the refused data, is gone without a backup | `<key>.backup` | Yes | ok |
| 46 two tabs write for 3 s, 5,000 rows | **46 of 51** letters stay, and 46 of 51 checks | 51 and 51 | Yes | ok |
| 43 two tabs write 2 ms apart, 3 x 12 rounds | A change lost in 36 of 36 (5 ms: 21 of 36) | 5 of 36 (5 ms: 0) | Sometimes | ok |
| 20 Back button, simulated | Old page, and the next save removes what page 2 wrote | Takes it | Yes | ok |
| 28 two rows with the same `id`, two tabs | One row is overwritten by the other | Both stay | Yes | ok |
| 27 `persist(a, { key: "a" })`, 32 two stores with one key | The last store overwrites the others. In 27 the key is `[object Object]` | All stay | Yes | ok |
| 05 `exclude: ["token"]` | **The token is saved** | Not saved | No, that is the problem | ok |
| 16, 17 a getter in the store, with undo or saving | Undo throws. Names are empty after a reload, then saved so | Works | Yes | ok |
| 18 a method in a saved store | "s.add is not a function" from the second visit on | Works | Yes | ok |
| 07 type, select all, delete, undo | Text does not come back | It comes back | Yes | ok |
| 14, 15 a `json()` copy goes back into the store | Frozen: the next `push()` throws | Works | Yes | ok |
| 08 one element has an error, 09 a computed value fails once | Others in the same round are not drawn. An element stays old for ever | Both follow | Yes | ok |
| 45 a key goes, another comes as `undefined`, 19 `json()` of circular data | The deleted text stays in storage. Crash (stack) | Right | Rarely | ok |
| 21 `Object.hasOwn()` in render, 38 two copies of jods on a page | Changes are not followed | Followed | Yes | ok |
| 11 `onrender()` stores its size, 12 `sort()` in render, 22 `s.draws++` in render, 37 and 52 `onUpdate()` writes a list or a time | **Tab hangs** | Works | Yes | ok (elements stop after 8) |
| 10 FAQ "fine: it does not read page.user" | **186 requests in 1 s**, no end | 2 | On the bill | **K** (390 without) |
| 13 field with `@change`, a clock in the same object | Typed "Ann Smith-Jones", field says "Ann" | Right | Yes | **K** |
| 47 `focus()` in `onrender()`, a progress in the same object | "hello world…" becomes "he", the rest goes into the dialog | Right | Yes | **K** |

### (b) Missing
- `computed()` in a store (01, 39). It is the first example in `AGENTS.d.ts` and `USAGE.md`. Also `cart.total = 1` gives no error
- `store.subscribe()`, `getState()`, `isComputed`, `diff`. `onUpdate()` does not run at the start, so `document.title` stays empty (25)
- `build()`, `store`, `stores`, `static hydrate` (24). Our docs tell agents to use `jods/h`, and that needs `build()`
- `flush()`, `entries`, `travelTo()`, `currentIndex`, `throttleMs`, `active` (26), errors for a wrong `batch()` (30). `size="big"` gives NaN (31), `this.signal` never ends for an element that has gone (29)
- `jods/persist`, `session`, `indexeddb`, `sync`, `stream`, `react`, `preact` would have to be written again: they use the store of jods 5 inside
- Of jods' own tests for store, undo, `json()` and elements, 405 pass with `dist/`. **148 pass with the prototype.** 118 are in 3 files that hang, and many fail only because one method is missing, so these are not 257 bugs

### (c) Different but fine, or better
- **Better:** one object in two places stays one after an undo, and a row in a variable still works after an undo (50). jods 5 fails at both, and our docs have to warn about it
- Two writes in one click are one undo step (26). I like it, but our first example for undo says otherwise. An array with a longer `length` is no undo step (41). A full storage writes one error for each letter (33: 20 errors, jods 5: 1)
- The same in both: an element that leaves and comes back (34), the page closing right after a change (51), a frozen start value (23), an error in the first drawing (40), `history()` throws on circular data (53)

## 2. The honest size
I built the missing pieces in `full/` (flags, so each can be weighed) and measured with the settings of `yard.mjs`. My copy passes 51 of 51 app tests, and 1,500 programs of the author's `fuzz.mjs`. It passes 310 of the 405 own tests, 316 with per-key tracking. Bytes are gzip.

| Piece | Packing | Three apps |
| --- | ---: | ---: |
| The prototype | 6,951 | 20,536 |
| My copy with nothing switched on (written for flags) | +333 | +753 |
| `computed()` and getters in a store, errors in computed values | +102 | +299 |
| `subscribe()`, `onUpdate()` as documented, a real `batch()` | +254 | +804 |
| `json()`: circular, dates, order of keys, copies that can go back | +97 | +278 |
| Snapshots that skip what did not change / `hasOwn`, two copies of jods | +87 / +27 | +266 / +75 |
| Undo: deleted text and `flush()` / `travelTo()`, `throttleMs` / `diff` in `entries` | +185 / +87 / +364 | the same |
| The `persist/local` of jods 5, nearly as it is | +621 | +1,118 |
| Elements: errors, loops, attributes, `signal` / `build()`, `stores` / `hydrate` | +141 / +61 / +52 | +433 / +182 / +153 |
| **All of it** | **9,362** | **25,533** |
| **Follow single keys** | **+85** | **+262** |
| **Together** | **9,447** | **25,795** |
| jods 5 | 14,155 | 35,577 |

**Finished: 9.4 to 11.5 kB for packing**, about 26 to 30 kB for the three apps. The lower end is measured. The upper end is a guess for the 89 own tests that still fail: one step for each write, and edge cases of elements. So the honest saving is 20 to 33%, not 50%.

**Where it comes from** (`node sub.cjs`, jods 5 against my copy with keys): undo 3,347 to 1,253 B, store with computed 3,702 to 1,619 B, elements 1,510 to 1,102 B, `json()` 761 to 126 B. `persist/local` is equal. Undo is nearly half of it, and may not need a new core at all.

## 3. Speed
Milliseconds of script in Chromium, both libraries in one page, 5 runs, middle value. Load was 10 to 17. "With keys" is my copy, measured in other runs, so compare it only roughly.

| Test (`speed/page.js`) | Prototype | jods 5 | With keys |
| --- | ---: | ---: | ---: |
| 5,000 keys in one object, one changes | **40.0** (5,000 drawn) | 0.2 (1 drawn) | 0.3 |
| 1,000 elements read `theme`, another key changes | 3.9 (1,000 drawn) | 0.1 (0 drawn) | 0.1 |
| The same, `theme` changes | **1.7** | 7.7 | 7.8 |
| 10,000 rows sorted in `computed()`, a letter typed in another key | **42.2** | 0.2 | 0.2 |
| 1,000 computed values on each other, the first changes | **98** | 0.9 | 85 |
| 240 kB saved, undo on, one letter | **12.8** | 0.8 | 0.3 |
| 4.3 MB saved, undo on, one letter | **353** | 11 | 0.2 |
| The same, save after the pause | in each letter | 79 | 99 |
| The same, undo | 515 | 65 | 146 |
| 300 writes, each in its own promise | 521 | 75 | 62 |
| 10,000 writes in a loop, undo and saving on | **19** | 2,101 (27 with `batch()`) | 22 with `batch()` |
| New store with 50,000 rows | 344 | 0.2 (it does the work later) | not measured |

- **Typing with 4.3 MB is not usable** in the prototype. Each letter walks the whole state several times and saves all of it. 87 B (parents are marked as changed) and the delayed save of jods 5 repair that
- **The prototype wins clearly** when many elements read what changes, and with a loop of writes. The second one is a weak point of jods 5
- Computed values on each other stay slow, also with keys: each one has a list of everything below it. Memory for the notes of 50,000 readers: prototype 24.4 MB, jods 5 24.5 MB, my per-key copy 59.6 MB. So per key in the simple way costs memory, and the log of jods 5 does it without

## 4. Is the idea wrong?
**Yes, at one point.** The log of jods 5 writes down [object, key, value]. The prototype only knows the object. So it can never know:

1. **which key someone read.** Programs 10, 13, 36 and 47 cannot be repaired with one node per object. In 36, a `hover` key that no element reads draws all 200 notes. "Split your objects" is no answer: people put `text`, `busy` and `error` into one store, our docs do it too, and an agent will not know the rule
2. **whether the value is different.** 500 elements that read `computed(() => s.count > 3)` draw 5,000 times for 10 changes that nobody can see, jods 5 draws 0 times (48). My per-key copy has the same fault: only a log with values can do this

More drawing is not only slower. A drawing sets `.value`, runs `onrender()` and starts loads. So "it only draws too often" is wrong: people lose text.

## What would have to be true to go on
1. Single keys are followed. Then 10, 13, 36 and 47 are right, for 85 B in packing. Its memory has to come down to about 25 MB in the test above
2. Data of jods 5 loads, and the `persist/local` of jods 5 stays, with all its rules. No new code for saving
3. Every program in `p/` shows the same as jods 5, or the change is in `upgrading.md` with a reason
4. All of jods' own tests pass, or each one that goes has a reason. Weigh it again after that. **Stop if packing is above 11.5 kB**
5. First try the cheap part alone: the new undo (snapshots that share, objects that stay the same) on the core of today. It could bring about 2 kB in packing without any of these risks. I did not build that, so it is a guess

## What I did not check
Firefox and Safari. Real phones. The real Back button (Playwright has no back/forward cache here, so 20 is simulated). IndexedDB, sync, React, Preact and TypeScript types. Server HTML only with jods' own tests. The table with 1,000 rows of `yard.mjs`. Leaks over hours. My copy in `full/` is there to weigh pieces, not to publish: I did not review it.
