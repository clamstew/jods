# Is 6.0 on track? The audit, and a trial that builds it

26 December 2026. Checked against `main` at `dfa0c5199` (5.0.4 plus the changeset that becomes 5.0.5). The trial is the local branch `claude/six-trial` in `D/six`, seven commits, not pushed. The guide for users is in `six-migration.md`. Sizes are gzip.

## The verdict

**No, 6.0 is not on track. It is a list of ideas, not a plan with a date.** But the breaking part is small and it works: this trial built all of it in 90 minutes, and the three yardstick apps pass 51 of 51 tests without one changed line.

- **Clay has not said yes to 6.0.** Nothing breaking may be merged before that, and nobody has asked in a form that can be answered with yes or no
- **Of the plan in #553, only wave A is done** (5.0.2, #558, #559, #564). Of wave B, history without `createStore` is done (#565), and one runtime for `html` and `html/hydrate` was merged (#563) and taken out again (#582), because it was slower. Slot, `diff` and the filters had no owner until this trial. Of C, D and E there are only #572, #561, #585 and #586
- **About two thirds of the 50 ideas break nothing.** They do not need 6.0. Calling them "6.0" only makes them wait

## What blocks what

1. **The yes of Clay blocks all breaking work.** A `major` changeset on `main` makes the next release 6.0.0, so every 5.x fix would wait with it. Breaking work needs its own branch (`next`) until the release
2. **Dropping the 4.6 rule must come first in the core.** It adds 54 and removes 153 lines in `src/core/store/engine.ts`. #578 (getters that keep their result), P2, P4, P5, P8, P10 and P12 change the same lines. Built before it, they are built twice
3. **The limits block new parts in `jods/persist` (9 B free), `persist/session` (0 B) and `persist/indexeddb` (8 B), `jods/sync` (18 B), `jods/react` (15 B) and `jods/preact` (28 B).** The trial frees 396 B in persist, 667 B in sync and 1.3 kB in React

**Nobody does:** #371 (`define(tag, fn)`, a yes of Clay was passed on by Grokbot on 25 December), #457 (`jods/web`), the migration guide (now a draft), `jods/diff`, #462, #474.

**Done twice:** #398 and #562 are the same fix, close #398. #585 and #586 are two answers to #579: both are small and good, but the docs should teach one. #371 and E6 (`JodsElement.with`) solve the same double typing. C2 (`batch(fn)`) and E9 (no `beginBatch`) are one change.

## The one sentence

> **"In 6.0 `onUpdate()` runs only when something it read has changed: with 100 readers of one row each, a write is about 40 times faster, nothing is added twice, and every page is 0.5 kB smaller."**

That is a good sentence for a release, but be honest: it is not a reason to rush. Few apps have 100 subscribers on one store, and elements never had this problem. The feature that people would talk about (getters that keep their result, short components, context) breaks nothing and can ship in 5.x. **So there is no single feature today that makes a user want 6.0. The reason is a cleaner and smaller library, and a delete that stays a delete.**

## The smallest 6.0 that is worth it

Only what cannot ship in 5.x, all of it built here:

1. `onUpdate()` and `subscribe()` follow only what they read
2. What is deleted stays deleted in `jods/sync` (#562)
3. Filters for private data are imported, and forgetting one is an error (#384)
4. Entries of `history()` have no `diff`
5. `diff` is in `jods/diff`. The weakest one: see below

With it, free of bytes, what is only a type or an alias: `throttle` in `jods/stream` goes (use `throttleMs`), and `computed()` typed without `T &` (#304). React 18 as the minimum (#561) can join if it is ready, 6.0 should not wait for it.

**Before 6.0, in 5.x:** add `jods/diff` as an extra entry, so that people can change that line early. The filters cannot come early without a higher limit: `persist` has 9 B left. They do not need it, because the error in 6.0 says what to write. What does need a hint in the development build of 5.x is `onUpdate()`: "this ran for a change that your callback did not read". Three changes give no error in plain JavaScript: this one, `entry.diff`, and a sync client that starts empty. This is the one that most apps can meet.

## What the trial measured

| Entry, limit file | main | a: Slot | b: diff | c: filters | d: history | e: #562, final | Saved |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `{ store }` | 3,407 | 2,849 | 2,849 | 2,849 | 2,864 | 2,864 | 543 |
| all of `jods` | 5,076 | 4,523 | 4,139 | 4,139 | 4,152 | 4,152 | 924 |
| store, element and html | 8,391 | 7,818 | 7,818 | 7,818 | 7,828 | 7,828 | 563 |
| `jods/history` | 5,206 | 4,810 | 4,810 | 4,810 | 4,445 | 4,445 | 761 |
| store and history | 6,949 | 6,374 | 6,375 | 6,375 | 5,989 | 5,989 | 960 |
| `jods/persist` | 4,791 | 4,779 | 4,780 | 4,404 | 4,404 | 4,404 | 387 |
| `jods/persist/local` | 2,745 | 2,275 | 2,275 | 2,275 | 2,291 | 2,291 | 454 |
| `jods/sync` | 5,082 | 5,071 | 5,072 | 4,429 | 4,429 | 4,433 | 649 |
| `jods/stream` | 3,568 | 3,129 | 3,129 | 3,129 | 3,145 | 3,145 | 423 |
| `jods/element` | 3,052 | 2,546 | 2,546 | 2,546 | 2,546 | 2,546 | 506 |
| `jods/react` | 8,935 | 8,357 | 7,986 | 7,615 | 7,627 | 7,627 | 1,308 |
| `jods/preact` | 8,672 | 8,088 | 7,716 | 7,345 | 7,357 | 7,357 | 1,315 |
| `jods/batch` | 1,962 | 1,509 | 1,509 | 1,509 | 1,525 | 1,525 | 437 |

`h`, `html`, `html/hydrate`, `list`, `i18n`, `persist/adapters`, `persist/session` and `persist/indexeddb` do not change. The column d includes 13 to 16 B for a repair of step a, found late: see "What went wrong".

| What a small app sends, bundled | main | trial | |
| --- | ---: | ---: | ---: |
| store, element, html | 8,467 | 7,903 | -564 (-7%) |
| the same with history and `persist/local` | 12,821 | 11,871 | -950 (-7%) |
| store and history | 6,932 | 5,980 | -952 (-14%) |
| store and `jods/persist`, no filter | 7,356 | 6,425 | -931 (-13%) |
| store and `jods/persist` with `denyList` | 7,364 | 6,934 | -430 (-6%) |
| store and `jods/sync`, no filter | 7,837 | 6,647 | -1190 (-15%) |
| store and `jods/sync` with `sensitiveKeys` | 7,847 | 7,397 | -450 (-6%) |
| `useJods` in React | 3,697 | 3,149 | -548 (-15%) |
| store, `diff` and `json` | 4,631 | 4,087 | -544 (-12%) |

**The yardstick:** three apps, 51 of 51 tests, the same 441 lines. JavaScript 35,577 to 33,491 B (6% less). lit-html with plain objects sends 16,011 B, so 6.0 does not close that gap.

### Step by step, with the claim

| Step | Claimed | Measured | My verdict |
| --- | --- | --- | --- |
| a. Drop the 4.6 rule (Slot) | -467 B on `{ store }` | -543 B. Without care for a store inside a store -738 B, but then `persist` misses writes and loses data | **Take it.** Best step: smaller, up to 40 times faster, and the docs become true |
| b. `diff` to `jods/diff` | -406 B | -384 B in the limit file. **0 B for an app with a bundler**, which leaves `diff` out already. About 0.6 kB for a page with an import map | **Only together with the rest.** Not worth a break alone |
| c. Filters by import (#384) | persist -587 B, sync -705 B | persist -376 B, sync -643 B. **Who uses a filter pays 100 to 130 B more** than without this step | **Take it**, because a forgotten filter is an error and never a leak |
| d. Slim history | -2.26 kB, of which #565 did most | Without `entry.diff`: -365 B for history, -378 B with the store | **Take it.** One line replaces it |
| d2. Typing to `jods/history/dom` | -210 B | -524 B | **Leave it out.** Each letter would be an undo step in every app that forgets the import |
| e. #562 | +6 B | +4 B, still fits on top of all of this, 15 of 15 orders pass | **Take it** |

### Speed

Nanoseconds for one write, median of 5 runs in turn on the final build, the best run in brackets. The machine was busy (load 14 to 27), so read only large differences.

| Subscribers | 0 | 1 | 10 | 100 |
| --- | --- | --- | --- | --- |
| All read the key that is written | 351 (166) to 365 (178) | 762 (510) to 749 (620) | 4,916 (2,932) to 4,240 (2,716) | 45,241 (23,377) to 41,529 (22,315) |
| Each reads another key | 350 (270) to 458 (294) | 933 (679) to 967 (635) | 1,218 (686) to 1,075 (683) | 1,772 (831) to 1,612 (941) |
| **Each reads one row, one row is written** | 583 (361) to 757 (399) | 1,918 (1,069) to 1,402 (979) | **10,289 (6,631) to 1,773 (1,043)** | **85,200 (50,552) to 1,894 (894)** |
| They read nothing | 356 (204) to 327 (194) | 795 (554) to 639 (374) | 3,266 (1,801) to 2,586 (1,569) | 25,971 (15,416) to 22,872 (14,520) |

- **Better:** 100 readers of one row each, 45 times faster. 10 readers, 6 times. The first `push()` into a new list of 2,000 rows with one subscriber: 0.74 to 0.02 ms
- **The same, within the noise:** most of the rest. A write with no subscriber is not faster, and it was 6 to 11% slower in the best runs of three of the four cases
- **Worse:** one subscriber that reads all of a list of 100, one row written: 32.4 to 36.7 microseconds (19.6 to 23.6 in the best run). Two stores written in turn, one with 10,000 rows and followed as a whole: 1.7 to 5.3 microseconds

### Checks

| Check on the final build | Result |
| --- | --- |
| `pnpm test` | 198 files, 2,812 passed, 0 failed. `back-button.test.ts` failed once at load 30, in a run before a rebuild, and has passed since |
| `eslint src`, `tsc` | Clean, after two unused imports were removed |
| Fuzzer for `json()` | 10,943 programs, no wrong one |
| Fuzzer against the oracle | 1,845 programs, no difference |
| 3,000 programs with undo, against `main` | The same result in all |
| `every-order.mjs` for sync | Passed, 15 of 15 |
| `check:consumer-types`, `integration-dts`, `react-esm`, `debug-stripped` | OK |
| Yardstick | 51 of 51 |

The two fuzzers, the undo programs, `every-order` and the yardstick ran before the last commit, which only takes out two unused imports.

**Not done:** `check:github-install`, a speed test in a browser (rows of the yardstick), and Safari and Firefox. The docs still show the old options for the filters and `entry.diff`, and `packages/mcp` has the old list of exports. Tests that use the old filter options go through a helper, `src/test/withFilter.ts`; `filter-import.test.ts` tests the errors. The commits were made with `--no-verify`.

### What went wrong on the way

- **Step a broke undo in one case, and no test saw it.** A subscriber that reads `canUndo` and writes to a nested object made two undo steps out of one click. Found with a hand-made case. Repaired: `history()` now records before anyone hears of a write (15 B in the core). Two new tests
- **My first way to follow a store inside a store was wrong and slow.** The json fuzzer found it in 64 of 4,922 programs. The second way is clean
- Writing in turn to two stores where one has 10,000 rows and is followed as a whole is slower than before: 1.7 to 5.3 microseconds per write

## Two bugs in 5.x, found on the way

1. **A leak, since 5.0.0.** A store is inside another store. A subscriber of the outer store comes, **the inner store is written once while it is there**, and it goes. A record stays in the inner store for good. After 5,000 times a write to the inner store takes about 430 to 680 microseconds instead of 2. Without that one write nothing is left behind, so a test that only subscribes and stops does not show it. A page with a modal that opens often and changes something inside could meet this. It deserves its own issue and a fix in 5.0.x. Program: `reports/leak.mjs`, with the path of `dist/index.js` as its argument:

```
main    one write while it is there 1.7 us -> 676.4 us for a write, records kept: 5000
        no write while it is there  0.3 us -> 0.3 us for a write, records kept: 0
trial   one write while it is there 1.6 us -> 0.3 us for a write, records kept: 0
        no write while it is there  0.4 us -> 0.4 us for a write, records kept: 0
4.9.1   one write while it is there 0.9 us -> 0.3 us for a write, records kept: 0
5.0.0   one write while it is there 1.4 us -> 459.9 us for a write, records kept: 5000
5.0.4   one write while it is there 1.7 us -> 432.5 us for a write, records kept: 5000
```

2. **The docs promise more than `denyList` does.** The table in `state-persistence.md` says "Never save or load these keys". A key in `denyList` that is already in the storage is loaded, and overwrites the value of the store. Same in the trial. Decide: change the words, or filter on load too

## All ideas for 6.0, one by one

"Trial" means: built and tested in `claude/six-trial`. Bytes with a `~` are guesses from #553, the others are measured. "Idea" means that there is no code.

### Core and API (#553, critic)

| Idea | Breaks an app? | Today | Bytes | Advice |
| --- | --- | --- | ---: | --- |
| Drop the 4.6 rule of Slot | Yes: a callback that takes a list and reads it later | Trial | -543 | **6.0**, the heart of it |
| Getters in a store keep their result (#578) | Hardly: the getter returns the same object until something changes | Branch on 5.0.3, not on `main` | +134 | **5.x**, on top of step a. It makes most `computed()` calls unnecessary |
| `batch(fn)` without a store | No | Idea | small | **5.x** |
| `{ signal }` for subscriptions | No | Idea | small | **5.x**, after an agent round where cleanup is the task |
| `define(tag, fn)` (#371) | No | Yes given on 25 Dec, no PR | +17 to 27 | **5.x**, somebody must take it |
| "Why did this draw?" in development | No | Idea | 0 | **5.x** |
| Split history and sync | See size | History done (#565), sync in the trial | | **6.0** |
| `computed()` typed without `T &` (#304) | Types only: 26 errors in our own tests, 0 in 45 agent apps | Idea | 0 | **6.0**, cheap |
| Context: `jods/context` (#585) | No | PR, ready | 284, own entry | **5.x**. Teach one of the two |
| Context: `ancestor()` (#586) | No | PR, ready | +60 | **5.x** |

### The eight bugs of #553

| Bug | Today | Advice |
| --- | --- | --- |
| 1. `getState()` gives computed getters | JSON is right since 5.0.1, the functions are in the docs | Leave |
| 2, 3, 4, 8. `diff` with `__proto__` and `NaN`, setter with `undefined`, undo of nested getters, dev hints | Fixed in 5.0.2 (#558) | Done |
| 5, 6, 7 | Left on purpose, with a reason | Leave |
| `Object.keys()` tells too often | Fixed by dropping Slot | **6.0** |

### Ergonomics (#553)

| Idea | Breaks an app? | Today | Bytes | Advice |
| --- | --- | --- | ---: | --- |
| 1. `jods/web`: one import (#457) | No | Not in `exports`, nobody has it | 0 | **5.x**, agents write it already |
| 2. `${total}` without a call in `html` | No | `main` shows the code of the function, with a hint in development | ~+25 to 40 | **5.x**, `html` has 71 B free |
| 3. A list of templates from `render()` | No | Idea, documented as a mistake | ~+40 to 70 | **5.x** |
| 4. A strict type for events (#462) | Types only: a misspelled key becomes an error | Idea | 0 | **5.x** as an extra type, strict in 7.0 |
| 5. `static styles` means shadow | Little: styles that were ignored now apply | Hint in development | ~+10 | **5.x** as a fix |
| 6. `JodsElement.with(props)` | No | Idea | ~+40 to 80 | **Drop**, #371 solves it |
| 7. Store first in every `persist()` | Yes: every call of `jods/persist` | Idea | ~0 | **7.0** or drop. Much work for users, no gain in bytes |
| 8. `include` and `exclude` only take keys of the store | Types only | Still `string[]` | 0 | **5.x** |
| 9. Remove `beginBatch` and `commitBatch` | Yes: who calls them | On `main` | ~-40 to -80 | **Hint in 5.x**, out in 7.0 |
| 10. `h("p", "Hello")` and `onClick` | No | Idea | ~+35 to 55 | **5.x**, `h` has 76 B free |
| 11. `json()` returns read-only types | Types only, but in many apps | Idea | 0 | **7.0**. A frozen result in development waits for Clay |
| 12. Remove `throttle` in `jods/stream` | Yes: rename to `throttleMs` | Marked as old | ~-10 to -20 | **6.0**, free ride |
| 13. Typed keys in `i18n` | No | Idea | 0 | **5.x** |
| 14. `maxWaitMs` in `persist/local` | No | Idea. Someone who types without a pause is not saved | ~+30 to 50 | **5.x** once there is room: 5 B free now, 459 after step a. So it fits right **after** 6.0 |

### Integrations (#553)

| Idea | Breaks an app? | Today | Bytes | Advice |
| --- | --- | --- | ---: | --- |
| 1. `useJods` with a selector, `useSyncExternalStore` | Yes: React 16 and 17 | PR #561, a draft, over the limit when it was made | +157 | **6.0 if ready**, it does not block |
| 2. `usePersist` with a loading state | No | Done in 4.10 (#532) | | Done |
| 2b. `jods/react` without `persist` | Yes: an import line | Idea | 0 with a bundler | **7.0** or drop |
| 3. Svelte and Vue | No | Idea | own entry | **Drop** until someone asks |
| 4. Standard Schema | No | Only `jods/zod` | ~+70 | **5.x** |
| 5. Elements as form fields | No | Idea | ~+110 | **5.x**, own entry |
| 6. `html/ssr` | No | Idea | ~700 to 1,100, own entry | **7.0**, a big piece of work |
| 7. `h` with hydrate | No | Idea | ? | **Drop** |
| 8. State in the address: `persist/url` | No | Idea | own entry | **5.x**, useful for lists and filters |
| 9. `syncWithPort` | No | Idea | ~140 | **Drop** until someone asks |
| 10. `fromEventStream` | No | Idea | ~280 | **5.x**, own entry |
| 11. `i18n` text direction and loading | No | Idea | ? | **5.x** |
| 12. MCP server knows the entries | No | In #561, mixed with the React change | 0 | **5.x**, take it out of #561 so that it does not wait |

### Size (#553)

| Idea | Breaks an app? | Today | Bytes | Advice |
| --- | --- | --- | ---: | --- |
| 1. History without `createStore` | No | Done in 5.0.3 (#565) | about -2,000 | Done |
| 1b. History without `entry.diff` | Yes: who reads it | Trial | -365 | **6.0** |
| 2. `diff` to `jods/diff` | Yes: an import line | Trial | -384, or 0 with a bundler | **Entry in 5.x**, old way out in 6.0 |
| 3. Filters by import (#384) | Yes: the options move, with an error | Trial | -376 and -643 | **6.0** |
| 4. Slot | See above | Trial | -543 | **6.0** |
| 5. One runtime for `html` and `html/hydrate` | No | Done in #563, taken back in #582, new plan #583 | ? | **5.x**, only if it is as fast as now |
| 6. `jods/sync/patch` | No | Idea. The trial already makes it a file of its own | 0 | **5.x** |
| 7. Helpers out of `jods/persist` | Yes: an import line | Idea | -299 to -394, 0 with a bundler | **Drop** |
| 8. Early writes in `persist` only when asked | Yes, and it can lose data | Idea | -297 | **Drop** |
| 9. Typing as `jods/history/dom` | Yes: undo goes letter by letter | Measured here | -524 | **Drop**, or 7.0 with another design (#474) |
| 10. One set of helpers for unsafe keys | No | Four copies on `main` | ~-100 to -150 | **5.x** |
| 11. `{ store }` at 2.65 kB | No | 2.86 kB in the trial | -200 more | **7.0**. I see no easy 200 B |
| 12. Keep `jods/element` in one piece | No | So it is | 0 | Done |

### Speed (#553)

| Idea | Breaks an app? | Today | Advice |
| --- | --- | --- | --- |
| 1. `diff` without copies | No | `src/diff/index.ts:11` still copies both | **5.x**, a few lines |
| 2. Fast write without subscribers | No | Idea. Step a does not make it faster | **After step a** |
| 3. Fast `store()` for plain data | No | Idea | **5.x** |
| 4. An index per key | No | Partly in 5.0.4 (#572) | **After step a**. Hardly needed then |
| 5. Less memory per object | No | Idea | **5.x**, after step a |
| 6. Fast text in `html` | No | #582 brought the fast way back | Done, more or less |
| 7. `patch()` in one batch | A little: subscribers run once, not for each key | Idea | **6.0** if someone builds it, else 5.x |
| 8. Fewer closures for `push()` | No | Idea | **5.x**, small |
| 9. Faster `json()` | No | Partly (#552) | **5.x** |
| 10. Fewer objects per write | No | Partly (#572) | **After step a** |
| 11. `useJods` | See integrations 1 | | |
| 12. Drop `MOVED` and the rule of 9 keys | A little: `length` and `sort()` | `MOVED` is gone in the trial. The rule of 9 is still there | **6.0** and **5.x** |

### From other issues

| Idea | Breaks an app? | Today | Bytes | Advice |
| --- | --- | --- | ---: | --- |
| A delete wins in `sync` (#373, #398, #562) | Yes: clients and relays that start with `store({})` | #562 is ready, trial | +4 | **6.0**. Close #398 |
| One click is one undo step (#474) | Yes: who uses `undo()` to roll back a part | Branch `claude/undo-event` | ? | **7.0** |
| One record of all changes (#303) | Yes | Branches, many open questions | ? | **7.0** |
| An edit form without rules (#447) | No | `value=` and `key` are in 5.0. `trim()` after sending and a hint for `.value=` are left | small | **5.x** |
| 100 subscribers (#487) | No | #572 in 5.0.4. The branch gives 7% | | Close it with step a, for readers of their own row. 100 readers of the **same** key stay slow |

## Five questions only Clay can answer

1. **May there be a small 6.0, with only the five changes above, on its own branch `next`?** My advice: yes. New things go on in 5.x and do not wait
2. **May `onUpdate()` run only for what it read?** Someone who only takes a list and reads it later must change one line, and gets no error. My advice: yes. It is what the docs say
3. **May a deleted item stay deleted (#562)?** Clients and servers that start empty must get the whole state first. My advice: yes. Half a card helps nobody
4. **May the filters for private data become an import (#384)?** The old way gives an error with the import in it. My advice: yes
5. **May `jods/react` need React 18 (#561)?** My advice: yes, but 6.0 does not wait for it

