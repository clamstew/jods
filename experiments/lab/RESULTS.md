# Every experiment of the lab, 24 December 2026

How could the next major version of jods look? Each idea is a small program on a branch, measured and then dropped, changed or kept. Nothing here is for a release as it is.

**How to run a variant:** `git switch <branch>`, then in `experiments/lab`: `node lab.mjs size <name>`, `node lab.mjs check <name>` (250 random programs in Chrome) and `node lab.mjs time jods,<name>`. Names are the folders in `v/`. Commits are in the last column.

Compare times only within one table. The machine was shared, with a load of 2 to 50.

## 1. What came out of it

| Idea | Result | Numbers | Verdict | Branch |
| --- | --- | --- | --- | --- |
| Small core: remember what was read, compare after a write | Right in 60,000 random steps of an independent agent | Table app 6,671 B, 4.5 has 10,110. First drawing 4.5 ms, 4.5 has 8.0. 602 B of JavaScript per row, 4.5 has 2,137 | **Base for 5.0** | `claude/moon-five` |
| Rows by a row function outside `render()` | 34 of 35 ways to write a list are right, the last one is also wrong in 4.5. The development build names a wrong row function | +543 B. One row changes in 0.01 ms, the core needs 0.68 | **Candidate** | `claude/moon-rowfn` |
| Edit form with only `value=` and a `key` | 21 of 22 cases in Chrome, today's plain form 12 | +340 B | **Candidate** | `claude/moon-edit-core` |
| Changes name items, not places: undo, sync and saving | Right with moves, reloads and undo. Clocks, cleaning up and old clients are open | 4,117 B for all three | **Right idea, needs its own plan.** `MOON.md` has it | `claude/moon-items` |
| One part in four forms: class, short, growing, plain function | A plain function is the shortest. Short form: 20 tokens less until there is state | 159, 159, 145, 108 tokens at the end | Keep the class, teach plain functions | `claude/moon-components` |
| Rows that draw alone for every `map()` | Old values with a counter or total outside of the row | 6,921 B | **Dropped** | `claude/moon-five-rows` |
| Row memory on 4.5 | The same fault | One row 1.11 to 0.09 ms, +1,110 B | **Dropped** | `claude/moon-map-rows` |
| Text in the hole's own node, on 4.5 | 417 of 418 tests for templates and elements pass | Draw 8.42 to 5.07 ms, 2,136 to 1,685 B per row, 27 B more | **For after 4.6** | `claude/moon-html-text-holes` |
| The first version of the small core | Right in the lab's check, but fails many tests of jods | 3,056 B | Became the small core | `claude/moon-readlog` |
| A plugin that makes templates smaller | 2 or 3 of 1,500 random pages differ | Saves 24 to 105 B | **Dropped** | `claude/moon-five`, `template-min*.mjs` |

Details and commands: `experiments/lab/RESULTS.md` on `claude/moon-five`, `MOON.md` on each branch.

## 2. Stores: how does the page learn what changed?

Branch `claude/moon-stores`. All passed 250 random programs. Milliseconds at a load of about 50. jods in the same run: 12.32 / 84.23 / 12.50 and 10,110 B.

| Idea | Size | edit / draw / select | Learned | Missing | Commit |
|---|---|---|---|---|---|
| 1 floor | 1,618 | 0.66 / 14.08 / 0.72 | A deep Proxy without tracking, app code unchanged | An unread key redraws everything | 4c20b9408 |
| 1b floor-eager | 1,612 | 1.61 / 14.28 / 0.69 | No get trap: reads 4 times faster than floor | Changes the input object | bfc2e69f1 |
| 2 raw-reads | 1,678 | 2.92 / 26.02 / 0.63 | Reads as fast as plain objects | Writes to a raw row outside a handler are silent | e318a2342 |
| 3 versions | 1,787 | 1.56 / 18.80 / 0.66 | Not smaller than sets; each flush visits all views | View cleanup | d316d84e7 |
| 4 accessors | 1,945 | 2.23 / 21.98 / 0.87 | Index writes can work; new key and delete throw | `length = 0` silent, Object.keys(list) empty, structuredClone wrong. Own board: declared keys, no delete | 4021c5f35 |
| 5 dirty | 1,804 | 0.94 / 23.29 / 0.60 | One comparison: 0.3 ms at 1,000 rows, 14 ms at 10,000 | A kept row written later is silent | 3344adac1 |
| 5b touch | 1,621 | 0.62 / 27.43 / 0.46 | The copy is not needed, the templates already compare | Same as dirty; an outside read also redraws | f2611a154 |
| 6 immutable | 1,879 | 3.96 / 37.71 / 0.46 | Drafts need only a get trap; same template = skipped row | Hand-written deps, trees only. Own apps | 78d1e0576 |
| 7 methods | 1,770 | 3.18 / 22.62 / 0.60 | Other writes throw | Writes after `await` and #fields throw. Own apps | 9b114ad69 |
| 8 signals | 1,996 | 6.76 / 36.21 / 2.63 | Fewest needless redraws, slow first read | Linked lists, cycle error. computed() not in the size | 133965e7e |
| 9 per-object | 1,765 | 1.96 / 21.88 / 1.45 | 231 B less than signals; root state is the bad case | | 15cd46dba |
| 10 getters | 2,129 | 7.36 / 21.93 / 1.35 | Works, on classes too, 133 B over signals | Not cached outside views, JSON holds the values. Own board | ba404451b |

**Learned:** tracking costs at most 380 B. The size of 4.5 is not in its store.

## 3. Templates: how does `html` get to the page?

Branch `claude/moon-templates`. Size of the table app, with short private names. Milliseconds in runs A, B and C.

| Idea | gzip | correct | edit / draw / select | learned | missing | commit |
|---|---|---|---|---|---|---|
| 1 tiny | 1,625 | yes | A 1.71 / 10.52 / 1.59 | the engine is about 1,050 B; one keyed list path serves every child hole | `>` in an attribute before a hole, two holes for one attribute | 788bd74a4 |
| 2 morph | 1,379 | yes | A 21.11 / 25.07 / 22.70 | focus and typed text stay, an open `<details>` closes | null attributes, true event order | c11eece2f |
| 3 vdom | 1,386 | yes | A 9.19 / 17.80 / 7.93 | small but slow untuned | `@focusin` and custom events silently do nothing | 157d0637f |
| 4 fnholes | 1,892 | yes, own board.js | B 0.12 / 18.56 / 1.31 | forgetting `() =>` is silent staleness | duplicate keys, moved top-level holes | c11560c79 |
| 5 compiled | 1,247 | yes, plain board.js | A 0.51 / 10.89 / 0.44 | runtime plus generated code about 670 B, mostly the keyed list | source maps, TypeScript, `<tbody>` must be written | 4cab8acda |
| 6 split | 1,588 | yes, plain board.js | B 0.10 / 15.47 / 1.54 | destructured closures survive; 93 of 104 docs/examples renders have a shape it takes | `if`, `let`, early return, defaults (refused); helpers draw all rows new | 254a0ce31 |
| 7 jsx (holes as functions) | 1,580 | yes, own board.js | B 0.12 / 24.52 / 1.52 | idea 4 in other clothes | SVG: children are made before the parent | 2e8147281 |
| 7 jsx-morph (plain render) | 1,077 | yes, own board.js | B 18.72 / 7.04 / 16.93 | smallest of all; every change makes all rows | SVG, custom events | 2e8147281 |
| 8 chunk-one | 1,946 | yes | C draw 11.00 | one insert | rows with one root only | d5b0ef1df |
| 8 chunk-clone | 1,949 | yes (60) | C draw 16.94 | 100 rows per clone was slower | same | d5b0ef1df |
| 8 chunk-html | 2,234 | yes | C draw 21.57 | one innerHTML was slowest | same | d5b0ef1df |
| 9 htmlfirst | 1,581 | yes, own board.js | B 1.33 / 26.29 / 1.44 | html in the page works with plain expressions | needs unsafe-eval, no line numbers, no types | a9e87a225 |
| 10 domstate | 1,834 | yes | A 0.50 / 6.88 / 0.51 | 336 B JS heap per row (tiny 993) | rows with holes between nodes save less | 45b4b2377 |

Preact: A 1.14 / 14.13 / 1.11, B 2.36 / 22.40 / 1.65, C draw 21.42.

**Learned:** fewer objects for each row made it faster and lighter. Drawing many rows from one copy did not.

## 4. Records: undo, saving and sync from one list of changes

Branch `claude/moon-records`, `node v/rec-<name>/test.mjs`. Size of the module.

| Idea | Size | Correct? | Learned | Missing | Commit |
|---|---|---|---|---|---|
| 1 undo, `rec-undo` | 895 B (jods/history 2,840) | 12,799 steps, plain and jods; 1,000 of 1,000 with foreign changes | Replacing a list breaks it: 621 of 1,000 with `filter`, 260 with `map` copies too | `canUndo`, limits, typing as one step, computed | 8806995db |
| 2 append-only log, `rec-log` | 1,198 B (jods/persist 2,984) | 2,000 fake disks, 6,450 stops, 807 full saves | 37 kB written instead of 32 MB for 500 edits, but whole JSON is only 0.18 ms at 1,000 rows | Two tabs on one key lose changes; real browser; versions | 6c02a16fe |
| 3 whole arrays to records, `rec-diff` | 633 B; 900 B with apply, invert, assign | 3,000 pairs | One computed per row: 1 run instead of 1,000 | Wrong with index as id, temporary ids, stale copies; no id means whole list | cb3a02efe |
| 4 two-tab sync, `rec-lww` | 1,759 B; 1,955 B with store writes | 1,000 runs, 10,362 deliveries lost | Ending equal is not enough: half rows showed in between | Removed rows stay forever; whole state is 246 kB for 65 kB of JSON | 32a691d97 |
| 5 server order, `rec-server` | client 1,161 B (1,314 B with store writes), server 575 B | 1,000 runs, 9,816 messages lost, refusals | The loser sees one jump, no flicker | Telling the app that a change had no place; waiting changes across a reload | 0a9bf8d63 |
| 6 `check(adapter)`, `rec-check` | 1,612 B | finds all known faults; `rec-lww` and Yjs without moves pass | Everything that breaks, breaks with 2 events | Loss, reconnects | 232cfd5d7 |
| 7 bug report as test, `rec-replay` | record 1,109 B, all 2,009 B | 32 of 32 errors repeat; the written test fails, and passes after the fix | Only changes from outside need recording; 26 steps become 3.8 | Clock, random, fetch, focus, "looks wrong" bugs | bd5ddafa8 |
| 8 one `log(s)`, `rec-all` | 2,615 B (history, persist and sync together 8,996) | 300 programs alone, 300 on two pages | Undo is a normal change: saved and synced for free | Most of the options, filters and checks of the three; my guess with them is 4 to 5 kB | 438ca03fb |
| 9 every state kept, `rec-time` | 505 B | 1,500 programs | 80 MB for 10,000 rows and 1,000 steps with a plain array, 1.1 MB in blocks of 32 | Blocks have only get and set: insert and remove are the hard part | 3cda9e821 |
| 10 derived data, `rec-views` | 764 B; 1,270 B with diff | 40,000 changes | 0.02 ms against 6.9 ms, but 24 ms when a diff must find the change | min, max, groups, a filter that depends on other state; sums of fractions drift | 8db4424b1 |

**Learned:** undo as a normal change is saved and synced for free. Places in a list are the wrong name for an item, which led to `claude/moon-items`.

## 5. How could the code of an app look?

Branch `claude/moon-api`. Tokens are words and signs here.

| idea | table B | correct | tokens table / board | learned | missing | commit |
| --- | ---: | --- | --- | --- | --- | --- |
| today's API (baseline) | 10,093 | yes | 184 / 366 | | | 70245600d |
| 1 `api-fields` | 10,208 | yes | 184 / 354 | hardly shorter; 34 of 100 usual app words are taken by HTMLElement; TypeScript with old class fields throws | attributes, props set before the class is known (lost, silent) | f8fdcfc3a |
| 2 `api-app` | 8,544 | yes | 148 / 338 | shortest JS, and 1.5 kB less, because JodsElement is gone | props, styles, shadow, lifecycle | f8fdcfc3a |
| 3 `api-one` | 10,109 | yes | as today | same size, only with one file per part and `sideEffects: false`; store alone 5,095, but 8,146 as one flat file in esbuild | crashes on import in Node (HTMLElement); 21 kB without a bundler | f24b7a7df |
| 4 `api-wake` | 2,336 (+489 on 6), server 473 | yes, every node kept | as 6 | the benchmark table cannot wake up: the parser adds <tbody> | text typed before the script comes is lost; streams; nested components | b72a98f41 |
| 5 `api-shadow` | 2,546 (+210 on 4) | yes | 166 / 338 | one `draw(state)` for both sides; styled before any script | state is sent twice; nested elements | f51722df4 |
| 6 `api-own` | 1,847 | yes | as the lab's `mount` | 105 lines, but 102 of 173 of jods' html tests | caret, focus on moves, SVG, DOM nodes, re-entry, elements, types | 70245600d, 9abb9208c |
| 7 `api-loud` | 10,119 | yes | as today | five blind apps need 24 fixes; the error says the right line in 24 of 24, today in 1 | messages were written after reading the answers; dist is a production build, so no messages without a bundler | 06187a418, eefcc26fb |
| 7b `api-guess` (extra) | 11,529 | yes | | accept what they guessed: 24 fixes become 1 | same unfairness; not shaken out | eefcc26fb |
| 8 `api-attrs` | 9,221, one script 8,907 | yes | 139 / 323 HTML | the whole board without script | strict CSP (nothing runs), types, components; `name` reads window.name silently | 1740644ad |
| 9 `api-later` | 10,202 (+92) | yes | | `later(s, "user", promise)`, 8 lines, late answers dropped | undo or a reload can land in "waiting" for ever | 078ed7248 |
| 9b `api-promise` | 1,951 (+104 on 6) | yes | | `s.user = fetch()` works, but hard to type | same | 078ed7248 |
| 10 `api-form` | 2,175 (+328 on 6) | yes | form: 427 today, 299 bind, 301 ref | not fewer lines, 30% fewer tokens; `bind` typo is silent, `ref` typo throws | dates, custom fields, undo per field | 410855fc4 |

**Learned:** agents without the docs all write `define(name, function)` and `undo`. Good error messages would have named all 24 of their mistakes.

## 6. Do not trust the small sizes

The variants in 2 to 5 pass the lab's check, but not the tests of jods. `api-own` with 1,847 B passes 102 of 173 template tests. The small core needs 6,671 B because it passes 172. What each feature costs there is in `experiments/lab/cuts.py` on `claude/moon-five`.

## 7. Found on the way

- An independent agent broke four things in the small core and most of the first items version. The lab's own random checks did not see them, because they never reloaded, never threw in a computed value and never kept a total outside of a list. **A check only finds what it does.**
- In 4.5: a computed value that was read once and dropped is kept by its store, 8 kB each
- In 4.5: a new key set to `undefined` arrives as `{}` through `jods/sync`

## 8. Added in the evening

| idea | result | number | branch |
| --- | --- | --- | --- |
| rows drawn alone when `.map()` gets a function from outside `render()` | works; a row that throws reports, the development build names a row function that reads something it should not. It does not see a total summed outside of the list | one label 0.01 ms, was 0.68; 34 of 35 ways to write a list right | `claude/moon-rowfn` |
| undo, sync and saving from one list of stamped parts | right in normal sessions, not when messages arrive out of order (166 of 1,500 sessions differ) or a clock is far ahead. Stopped, plan for 5.0 in its MOON.md | undo and sync 3,751 B | `claude/moon-items` |
| the edit form: `value=` follows the store, `key` on an element starts a new form | 21 of 22 cases in Chrome, the same as with today's code and the same three rules; the last case fails in both | +343 B | `claude/moon-edit-core` |
| how short can a component be? | a plain function is shortest at every step, the short form only helps until the component needs a class | tokens in five steps: class 46/65/107/146/159, function 19/37/84/108/108 | `claude/moon-components` |
| all that held, together, with `onrender()` | script time for many writes at once is now below 4.5 | 7,652 B, 4.5 has 10,110 | `claude/moon-next` |

`moon-next`: `cd experiments/lab/check && node build.mjs && node burst.mjs` for many writes, `node lab.mjs time jods45,jods` in `experiments/lab` for the table.

## 9. A function in a hole is drawn alone (December 25)

`<td>${() => row.label}</td>`: when `row.label` changes, only that text is written and the element does not run again. Branch `claude/moon-bound-text`, commit 0db2913c2, made from `claude/moon-next`.

**Verdict: not for 5.0 as it is.** An edit gets about as fast as in Preact with signals, and the first edit on a new page gains most. But everything that draws the element gets slower, and every page pays for it. It misses the limit of 250 B.

All times: Chromium, 1,000 rows, 9 rounds, on a **busy** machine (load 7 to 12). Compare only within a table.

Time until the page is placed again, in ms, middle (lowest to highest), measured with the third of six versions:

| | next | label in a function | label and class | `row()` | Preact with signals |
| --- | ---: | ---: | ---: | ---: | ---: |
| Edit, the first change on a new page | 20.8 (6.5-37.7) | 5.4 (3.4-12.1) | 6.9 (2.9-15.1) | 25.3 (15.6-59.4) | 4.7 (2.8-7.9) |
| Edit, later | 5.4 (3.1-10.4) | 3.0 (2.3-6.6) | 4.4 (2.3-8.6) | 3.3 (2.2-7.4) | 3.2 (1.9-7.4) |
| Select, the first change on a new page | 9.3 (3.5-15.9) | 17.4 (11.1-26.0) | 15.6 (9.4-69.2) | 17.8 (10.5-35.7) | 2.4 (1.9-6.6) |

Script only, in ms, the middles of two series. The columns with functions are the last version but one in the first series, and the last one in the second. Lowest and highest were not kept:

| | next | label in a function | label and class | `row()` | Preact with signals |
| --- | ---: | ---: | ---: | ---: | ---: |
| Draw 1,000 rows | 6.6, 8.5 | 8.2, 11.0 | 7.9, 11.1 | 5.8, 9.7 | 12.0, 15.7 |
| Edit | 1.5, 1.7 | 0.5, 0.6 | 0.5, 0.6 | 0.4, 0.5 | 0.2, 0.2 |
| Select | 1.1, 1.5 | 1.9, 2.2 | 1.1, 1.4 | 1.5, 2.0 | 0.7, 0.8 |
| Remove, right after a new list | 1.7, 1.8 | 2.1, 2.5 | 2.7, 3.2 | 2.2, 3.6 | 0.8, 0.9 |

- **Why the rest gets slower:** a drawing of the element has to run each function again, because it may use something else now. In the store, 1,000 watchers cost only 0.2 ms to make and 0.1 to run again. The rest is work per row in `html`
- **1,000 watchers of `s.selected`:** cheap enough when it compares first and writes only what is different. Then a select takes as long as without. With only the label in a function it takes longer
- **Bytes:** the page 9,060 B, limit 8,800, the draft 8,614. `jods/html` 5,481 of 5,400, `jods/element` 3,330 of 3,200. `row()` is still in there; without it the page is about 80 B smaller. Six versions, the smallest was about 380 B more than a draft without `row()`
- **Right:** 2,694 tests, and 4,500 random steps where three elements with functions in random holes show the same page, keep the same rows and leave no watcher behind (`hole-random.test.ts` has a part of that)
- **Rules to learn:** not for `@click=`, `.any=`, `key=` and `on...=`. One use of a template is one unit, so a list in a function runs again with the title next to it. Forgetting the function is right, only slower
- **Against `row()`:** it never shows old values, and the first edit is much faster. `row()` was faster for a remove later on, and costs only pages that import it. At most one of the two should exist

**What this does not show:** times on a quiet machine, so whether drawing 1,000 rows stays within 5% is open (1.3 to 2.6 ms more script here, so probably not). Memory was not measured. Nobody tried whether people or agents know when to use it. `static hydrate` draws once more to find out what the functions read. `row()` and such functions together were not tried.

To measure on a quiet machine (the new "first" tests in it have not run yet): `git switch claude/moon-bound-text && pnpm install && pnpm build && CHROME=<path of Chromium> node bench/run.mjs 21 --next`.

**Found on the way:** in the draft, a component with a property called `end` inside an element with a changed `key` threw an error. 4.9.0 is right. Fixed on `claude/moon-next`, 2822d5b0f.
