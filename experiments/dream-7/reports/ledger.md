# The ledger: what jods already tried

Written December 26, 2026, from all 582 issues and pull requests (state of that day, npm has 5.0.4). All numbers are copied from the issues named in the row. I ran no benchmark again. Sizes are gzip.
**Result words:** built, dropped (measured, then not taken), rejected (not worth measuring, or a choice), held (works, waits), open.
Before you try something again, look at the last column. If you do not have that new fact, spend the day on something else.

## 1. The ledger

### Core and tracking

| Idea | Issues | What happened | Evidence | Would change our mind |
| --- | --- | --- | --- | --- |
| A new, smaller core | #304 #305 #530 | Built, 5.0 | `{ store }` 4,481 to 3,322 B. JS memory for 1,000 rows 2,268 to 786 kB. Change one row 7.1 to 5.3 ms, Preact with signals 3.6. Worse: first write beside a reader of 10,000 rows, 0.01 to 5.0 ms, once | A win in whole apps, with all tests passing. Not a win in a sketch |
| Twelve tiny stores from zero | #304 | Sketches | Whole table app 1.6 to 2.1 kB, jods then 10.1 kB. Exact tracking costs 378 B (1,618 to 1,996 B). Date, Map, undo and real unmounting are missing | A sketch that passes the real test suite |
| A version number in each object, no subscriptions | #313 #92 | Prototype | Change one of 10,000 rows 0.010 ms, Preact signals 0.020. A write with undo 1.1 µs instead of 12.5 ms. But sync and saving walk the whole store: 146 µs per write | Pointers to the parent for the common case (see section 2) |
| Compare the versions of all parents on every read | #101 #338 | Dropped | Hung on stores with a cycle | A design that cannot meet a cycle |
| Subscribers called only for the path they read | #177 #305 | Open | One write with 1,000 subscribers 1.41 ms to 395 ns. But first read of 1,000 rows 934 µs, Preact 59, and 22 of 59 behaviours differ. In 5.0 the write takes 0.7 ms | A real app with more than 100 subscribers on one store |
| As fast as Valtio with many subscribers | #487 #488 #527 #528 | Closed, a part built | #527: 416 B more, 2.4 to 2.9 times faster with 100 subscribers, nothing for elements, Valtio still 4 times ahead | Same as the row above |
| Index for keys that nobody reads | #530 | Built, in another form | A write to an unread key with 1,000 subscribers 14.58 to 0.485 µs, 67 B | Done |
| Many writes before the next drawing | #572 | Built, 5.0.4 | 4,000 rows 64 to 6 ms, `{ store }` 3,323 to 3,407 B | Done |
| Getters instead of a Proxy | #177 #305 | Rejected | Fast, but `delete` fails without a message | An API without `delete` on stores |
| Getters that remember their result | #210 #578 | Open, for 6.0 | 134 B, against 437 B for `computed()`. 100,000 reads 306.5 to 7.7 ms. On the 3.x core the same idea made creation 82 to 116% slower | Measure once more on the 5.0 core, then decide |
| `computed()` typed without `T &` | #304 | Open, needs a major | 0 new errors in 45 agent apps, 34 examples and 284 docs samples, 26 in our own tests | It is cheap. Only 6.0 is the question |
| Tell subscribers later, in a microtask, so no `batch()` | #177 #281 #305 | Rejected as default | `batch()` is cheap since #282 (10,000 rows about 5.8 to 0.004 ms). "The next line sees the change" would end, and errors would not reach the line that wrote | A design where reads are current and only calls wait, with a list of apps that break |
| `batch(fn)` without a store, `{ signal }`, `using` | #474 #466 #553 #85 | Open | No measurement. Two of 15 agents forgot `batch` in #474 | One agent round where cleanup is the task |
| Free computed values that nobody uses, with WeakRef | #454 | Dropped for 4.x | 110 B, and writes that tell 10 computeds 241 to 473 ns. 5.0 frees them by design | Not needed |
| One object in two places | #460 | Built, 5.0 | 936 of 6,000 random programs were wrong in 4.5, now 0. After a reload or undo it is two objects again | Items with names (section 2) |
| Warn when a pushed plain object is changed later | #443 | Rejected | About 600 lines of hints for a mistake that 0 of 78 agent apps made | One real app with this bug |
| A store inside a store | #444 #445 | Supported, one bug open | Undo turns the inner store into a plain copy, 94 B to fix | It is a bug, fix it when there is room |
| `json(b)` in a subscriber of `a` also follows `b` | #330 #505 #525 | Rejected | With it, an ordinary app that saves to a server sent 189 requests in a second and never stopped, 4.8.0 sends 1. A warning instead was 220 lines, and 0 of 116 agent apps needed it | Not again |
| Draw lists from `json(store)` | #301 | Works, not advised | 10,000 rows 23.9 to 4.3 ms, plain array 1.4 | The `plain` prototype makes this the main question |
| No arguments for subscribers, no `setState()` | #96 #530 | Built, 5.0 | 775 B less | Done. 324 B more are possible with fewer fields on elements |
| No methods on the store at all | #200 | Open | Alone 4.60 to 3.23 kB, in a real app only 415 B less. `store()` 3.9 times slower with a WeakMap | A symbol instead of a WeakMap, measured in an app |
| `watch(read, effect)` | #325 | Open | Prototype of 247 B, about 20 lines | Agents make fewer mistakes with side effects when they have it |
| WASM core, a query layer, a CRDT in the core | #29 #36 #26 | Rejected | Copies between WASM and JS cost more than they save. For real merging there is a Yjs recipe (#541) | Nothing in sight |
| Build on TC39 Signals | #11 #86 | Waits | Proposal is at Stage 1 | Stage 3, or two browsers ship it |

### Templates and lists

| Idea | Issues | What happened | Evidence | Would change our mind |
| --- | --- | --- | --- | --- |
| One text node per value, no comments | #305 #530 | Built, 5.0 | Draw 1,000 rows 8.42 to 5.07 ms of script | Done, do not lose it again (next row) |
| One engine for `jods/html` and hydrate, the slow one | #563 #582 | Merged, released, taken back | Draw 31.0 to 37.8 ms, memory 0.82 to 1.29 MB, html 3,629 to 3,862 B | Never this direction |
| One engine, the fast one, hydrate as a thin part on top | #583 | Open | Both together were 7,044 B and became 5,182 B in #563 | Go, with a browser run before the merge |
| `.map()` rows that draw alone | #305 #304 | Dropped | One row 1.11 to 0.09 ms for 1.1 kB. 29 of 30 list shapes right, but rows show old outside variables | A proof at build time that a row uses nothing else (`compiler`) |
| `row(fn)` around a row function | #304 #466 #530 | Dropped before 5.0 | Change one 3.7 to 2.7 ms, but select 1.3 to 1.7 and remove 4.0 to 5.3, 316 kB more memory | Same |
| `each(items, row)` | #304 | Dropped | Change one 3.5 to 1.6 ms, select 2.2 to 3.2. Destructured values go stale | Same |
| A function in a hole, `${() => row.label}` | #304 | Rejected | About 450 B on every page | The bytes only for those who use it |
| One element per row | #304 #509 | Advice in the docs | Change one 0.1 ms, first draw 21.8 instead of 11.2 | Done |
| Ten other ways to draw | #304 | Sketches | Compiled 1,247 B, HTML and morph 1,379, virtual DOM 1,386, functions in holes 1,892. A small copy failed 71 of 173 template tests (#371) | A sketch that passes those 173 tests |
| Fewer objects per row | #304 | A part is in 5.0 | 336 B per row in the sketch, Preact 1,164, jods then 2,137 | Memory becomes a reason why people choose |
| Patch the page straight from the record of writes | #313 | Dropped | Wrong when a row reads its neighbour | Not without tracking of reads |
| Clone templates, move few rows | #297 #296 #570 | Built | Create 20.4 to 9.6 ms. Swap 997 moves to 2 | Done |
| Tell the renderer which places changed | #113 | Closed | 49.30 against 1.10 ms for 2,000 rows, then solved by keyed lists and cloning | Profiles that show the compare as the top cost |
| `jods/h` with one `render()` | #358 | Rejected by Clay | One of 1,000 rows 20 to 0.4 ms, 398 to 988 B, 13 to 9 lines | Agents get `build()` wrong, or it costs about 200 B |
| An edit form that is right without rules | #447 | `value=` built, 5.0 | Old way right in 11 of 22 cases, `value=` with `key` 21, `edit(todo)` 21 | Section 2 |
| Order after a drag library moved rows | #574 | Open | 178 of 3,020 random cases wrong, about 50 B to fix | It is a bug |
| A message for values inside `<style>`, `<title>`, `<textarea>` | #316 #173 | Open | Shown as nothing, no message (I ran it on `main` today). The docs say so | It is a promise of ours, see section 4 |

### Components

| Idea | Issues | What happened | Evidence | Would change our mind |
| --- | --- | --- | --- | --- |
| `define(name, fn)`, a short form | #371 #475 #457 | Decided for 5.0, but not in 5.0.4 | 13 of 15 agents used it. Output tokens 27,308 to 24,513. Tests 98.4 and 97.3%, 0.2 points under the line. 27 B | Section 2 |
| `jods/web`, everything for a component from one place | #457 | Open | 5 of 5 agents import it from one place, 14 of 21 mistakes were imports, 0 B in a bundle | Section 2 |
| Class fields as state | #371 | Rejected | 34 of 100 usual names already mean something on an HTML element | Another base class than `HTMLElement` |
| Follow what `render()` reads, `this.signal` | #214 #270 | Built | 105 B and 72 to 81 B | Done |
| A hook to plan updates | #111 | Rejected | Override `update()` | A case where that fails |
| Hydrate as a flag on the class | #345 #537 #545 | Own entry instead | Inside `jods/html` it was 1.09 kB more | #583 |
| Pages as HTML from the server | #202 #387 | Open | Notes app on slow 4G shows content after 617 ms, HTML pages after 204 to 228 ms | `htmlfirst` answers this now |
| Context, `ancestor()` | #579 #585 #586 | Open pull requests | 284 B and 169 B | One of ten agent apps that needs it |
| Loader and action parts for React Router and Remix | #453 #262 | Removed, 5.0 | 83 lines with the framework alone, 121 with jods | Not again |
| Fine-grained `useJods` | #132 #561 | Open, for 6.0 | 5,000 to 100 renders, 707 B automatic, or 157 B with a selector | Pick one of the two |
| A router | #238 | Recipe | Would have saved about five lines on a real site | An app with `/users/:id` that says otherwise |
| An app as YAML, UI made by a model, llm-min | #187 #182 #35 | No work | No evidence | An agent round that shows it |

### History

| Idea | Issues | What happened | Evidence | Would change our mind |
| --- | --- | --- | --- | --- |
| Typing is one undo step | #470 #473 #476 | Built | Tests only | Done |
| One click is one undo step | #474 | Held | Works on `claude/undo-event`, 3,997 of 4,000 B | Section 2 |
| Undo takes back only your own changes | #303 #461 | Open | From records: 895 B instead of 2,840, but right in only 621 of 1,000 sessions at first | `record` works on it |
| Share unchanged parts between steps | #285 | Built | One cell in 10,000 rows 59 to 3.2 ms | Done |
| Smaller history on the store's own copies | #565 #573 | Built, 5.0.4 | 1,987 B less alone, but only 269 B in an app. A write with 1,000 keys 1.6 to 3.1 ms | Done |

### Persist

| Idea | Issues | What happened | Evidence | Would change our mind |
| --- | --- | --- | --- | --- |
| Small entries for each storage | #230 | Built | Adds 579 B, not 3.28 kB | Done |
| Two tabs keep both changes | #461 #501 | Built, 4.9 | Lost letters 862 of 8,033 to 10 of 8,010. In the same moment 144 of 1,373 edits still lost | Items with names |
| Merge lists by id | #440 | Open | 79 to 226 B, 2 of 406 tests fail, of two items with one id one is lost | Section 2 |
| Skip saved values of another type | #412 | Dropped | Threw away good data | Not again. `validate` does it |
| Filter for private data as an import | #384 #553 | Open, breaking | 587 B less in persist, 705 B in sync | 6.0 is the moment |
| Tell the app that saving works again | #511 | Open | 7 to 8 B | Room in the limits |
| `persist/local` and `sync` on one store | #430 | Open | 52 of 297 cases lose the last write, full `persist` 0 | A warning at start |
| Back button within 100 ms | #517 #522 | A part built | 13 to 18 B for the rest | A user who meets it |
| One store in a SharedWorker for all tabs | #56 | Open, never tried | "An example app would prove or disprove it in a day" | Section 2, the browser facts changed |
| `retries` for API storage | #428 | An option that does nothing | Still in the types on `main` | Build it or delete it |

### Sync

| Idea | Issues | What happened | Evidence | Would change our mind |
| --- | --- | --- | --- | --- |
| Four options that did nothing | #284 #312 | Fixed | In 3.4.0 `sensitiveKeys` were sent in clear text | Done, never again |
| A delete wins over an edit | #373 #398 #562 | Held for 6.0 | Half items 60 of 500 to 0. Sides that end the same 364 to 406 of 500 | Clay's yes for 6.0, and a rule for servers that still run 5.x |
| Changes name the item, not its place | #303 #398 #440 | Prototype | 3,000 sessions: 2,808 differ to 0. Reload 520 of 1,500 to 0. Undo, sync and saving 4.1 kB, Yjs alone 25.4. Not solved: wrong clocks, a side with 4.x, messages out of order | Section 2 |
| The server decides the order | #303 | Sketch | 1,314 B, and 575 B on the server | Apps that always have a server |
| One log for undo, saving and sync | #303 #313 | Sketch | 2,615 B, today 8,996 B, a guess of 4 to 5 kB when finished | `record` works on it |
| A checker for any sync code | #303 #307 | Sketch, never tested with agents | 1,612 B. Every sync that breaks, breaks with two events | Section 2 |
| Last write lost when you stop | #318 | Open, solved on paper | Fits, 5,297 of 5,300 B, 150 tests pass | Build it |
| Models that replay against the real build | #295 #292 | Built | The fuzzer found 56 of 57 planted bugs | Keep |

### Agents and docs

| Idea | Issues | What happened | Evidence | Would change our mind |
| --- | --- | --- | --- | --- |
| "Least code" as our claim | #472 #484 #496 | Rejected by the numbers | jods 186 lines, Svelte 206, Vue 214. Without one app the lead over Svelte is 2 lines. Tokens 424,000, Svelte 175,000 | A larger app, and fewer tokens |
| A guide inside the package | #485 #507 #523 | Built, then no more gain | 12.6% fewer tokens, then 21.5%, then 1.9% (-6.5 to 9.9) with 160 builders. `USAGE.md` was read by 0 of 18 | A new kind of guide, not a better text |
| Code reviews are easier with jods | #483 | Not shown | Bugs found 47, 46 and 42 of 48. 15 to 18% less to read | Harder bugs, about 190 reviews |
| Docs in small pieces through MCP | #154 #304 | MCP built | From memory 0 of 5 apps ran. With an answer of 956 tokens 3 of 3 | Keep |
| Docs search by meaning | #329 | Dropped | 37 of 47, the line was 43. Local model 40, with 28 MB | A small model in the browser or in Node |
| A list of questions as a tool | #329 #426 | Page yes, tool no | 45 and 42 of 47, then 41 and 38 with new questions | Questions from real users |
| Hosted MCP | #425 | Later | Costs money and care | More users |
| The docs site made with jods | #343 | Tried | 9.55 kB per page, Docusaurus 333 kB, no library at all 2.37 kB | Clay wants to own a site builder |

### Size

| Idea | Issues | What happened | Evidence | Would change our mind |
| --- | --- | --- | --- | --- |
| `{ store }` under 3 kB | #102 #553 | Open | 2,955 B once, without batch, then it grew. 467 B can go with the 4.6 `Slot`, estimate 2.65 to 2.70 kB | Count the app, not the entry |
| Many small savings, a plugin that minifies templates | #96 #459 #304 | Finished | 53 ideas gave 534 B, the rest 0 to 10 B each. The plugin saves 105 B at most | Nothing. Only leaving out features helps |
| Share helpers between entries | #229 | Rejected | There were no doubles, inlining made it 241 B larger | Not again |
| `diff` out of the main entry | #553 | Open, breaking | 406 B | 6.0 |
| jods apps smaller than Preact apps | #174 #229 | Not reached | Kanban app 19.77 kB, Preact 10.68. Lines 970 and 1,260 | `plain`, or section 2 number 10 |

### Process

| Idea | Issues | What happened | Evidence | Would change our mind |
| --- | --- | --- | --- | --- |
| Pass lines written before the test | #305 #371 #329 #485 | Used, twice overruled | #305 said stop and 5.0 came. #371 missed by 0.2 points and was accepted | Say in the first text who may overrule it |
| Random programs beside unit tests | #292 #460 | Built | Found what 1,366 tests missed | Keep |
| Speed check in a browser before a release | #478 #552 #582 | Not automatic | Three slow releases: 4.7.0, 5.0.0, 5.0.4 | It is the cheapest open job here |

## 2. Forgotten gold

None of these is with the running prototypes (`plain`, `backward`, `compiler`, `record`, `htmlfirst`, `prover`, `six`). Where one is near, I say so. Best first.

1. **Accept what agents already write: `jods/web` and `define(name, fn)`** (#457 #371). Why: all five agents that wrote from memory chose it. Evidence: 24 fixes needed on 4.5, 1 if we accept their guesses (the sketch saw the answers, so expect less). Clay's yes for 5.0 is in #371 (passed on by Grokbot), and it is not in the package. **Next test:** 10 fresh agents without docs, half with these two. Count the apps that run at the first try.
2. **A checker that people can run on their own sync or saving code** (#303 #307). Why: I know of no small library that has it, and it also helps people who do not use our sync. Evidence: 1,612 B, breaks show with two events. **Next test:** 5 agents write a two-tab sync, then get the checker. Half a day. Near `prover`, but this one plays with the order of messages.
3. **A list where items have names** (#303 #440 #461 #398). Why: one cause behind lost edits in two tabs, half items, and objects that point to the wrong item. Evidence: 2,808 of 3,000 sessions differ, then 0. **Next test:** only the merge by id of #440 (79 B in `persist/local`), run against the random programs of #501. Tell `record` first, it needs the same names.
4. **One click is one undo step** (#474). Why: 2 of 15 agents forgot `batch()`, and no user wants half an undo. Evidence: a branch where all tests pass. It waited because `undo()` used as a rollback inside the event would change. **Next test:** join the steps at the end of the event, run the tests, add a click that also submits.
5. **Getters as the only way to derive** (#578 #304). Why: one idea less to learn, plain JavaScript, and TypeScript error TS7022 goes away. Evidence: 134 B, 40 times faster than getters today. **Next test:** move the 45 agent apps from `computed()` to getters by script, run their tests. One day. It must be in 6.0 or wait for 7.0.
6. **`edit(todo)` for forms** (#447). Why: "the biggest saving is in forms" (#371). Evidence: 48 tokens for a small form and 136 for a large one. What shipped in 5.0 needs 71 and 200. Both are right in 21 of 22 cases. Helper of 494 B. **Next test:** 6 agents, one form task, no docs for either way.
7. **A version number in each object** (#313). Why: no subscriptions, so nothing leaks, and memory and undo get cheap. Evidence: a row among 10,000 in 0.010 ms, jods 3.4 needed 80.9. **Next test:** pointers to the parent for objects with one place, then the random programs of 5.0. Stop if one is wrong after two days.
8. **The first change on a fresh page** (#509). Why: users feel the first click, and our main benchmark measures code that the browser has already optimized. Evidence: jods 8.9 ms, Lit 4.9, Preact with signals 4.0. About 3.2 ms is code that the browser has not optimized yet. **Next test:** 21 fresh pages for each variant, with a trace that names the slow functions. Half a day.
9. **One store for all tabs, in a SharedWorker** (#56). Why: with one owner there is nothing to merge. New fact: #56 says that iOS Safari cannot do it. [caniuse](https://caniuse.com/mdn-api_sharedworker_sharedworker) now lists iOS Safari from 16.0. Chrome on Android is new and sources disagree (151 or 154). **Next test:** the example app that #56 asks for, one day, with the two-tab test of #501.
10. **`npx jods add undo`, code you own** (#307 #303). Why: the yardstick apps weigh 35.6 kB with jods and 16.0 with lit-html on plain objects. Apps that copy in only what they use can close that. Evidence: small parts exist (undo from records 895 B), no agent test yet. Known danger: a copy gets no fixes. **Next test:** take one agent app, replace jods with only what it uses, count bytes, lines and failed tests. Half a day.

Close behind: `watch` (#325), docs that start from the symptom (#426), "why did this draw" from the list of reads (#553).

## 3. Lessons that came back again and again

1. **Plain objects and "draw again" is the rival to beat.** 264 lines and 5.3 kB, jods 267 lines and 13.6 kB (#304). In #472 lit-html passed as many tests with less than half of the tokens. We found it on December 23 and kept building the store.
2. **Small sketches are small because the hard parts are missing.** The core grew from about 1.55 to 3.3 kB on the way to being right (#304). See also #313, #371.
3. **Every trick for faster rows shows old values or makes something else slower** (#304 #305 #530).
4. **An independent check finds what the author missed.** Reload in #303, endless requests in #505, wrong numbers in #567.
5. **Random programs find what unit tests do not** (#292 #295 #460).
6. **A place in a list is not a name** (#398 #440 #461).
7. **Measure speed before the release, not after** (#478 #552 #582).
8. **Count the whole app, not one entry.** 1,987 B less became 269 B (#565), 1.37 kB became 415 B (#200), and #563.
9. **Count how often a mistake happens before you build a warning.** 0 of 78 (#443), 0 of 116 (#525).
10. **An option that does nothing is worse than no option** (#284 #338 #428).
11. **Full size limits stop good small fixes.** 7 B in #511, 50 B in #574, 94 B in #445.
12. **More text for agents helps once.** 21.5%, then 1.9% (#507 #523). Agents read what is in `node_modules`, not our docs (#485).

## 4. Claims that the evidence does not carry, or not any more

| Claim | Where | What the evidence says |
| --- | --- | --- |
| "using less code, fewer tokens and fewer mistakes than with anything else" | `CONSTITUTION.md` (a goal) | Tokens: 424,000 against 175,000 for Svelte (#484). Tests: jods 98.0 and 98.3%, lit-html 98.0, all others 100% (#500). Less code: only from one of three apps (#496). As a goal it is fine, as a description it is wrong |
| "Whole apps ... as fast or faster, and no bigger" than Preact | `CONSTITUTION.md` | Yardstick apps 35.6 kB, Preact with signals 29.0. Change one row in #530: 5.3 ms against 3.6 |
| "**Should the core be rebuilt?**", still listed as open | `CONSTITUTION.md` | Answered by 5.0 (#530) |
| "**No silent failure.**" and every option has a test | `CONSTITUTION.md` | `retries` does nothing (#428), values in `<style>` show nothing (#316), Map and Set (#302) |
| "**We never write over data we could not read.**" | `CONSTITUTION.md` | Two stores with one key (#317), `persist/local` with `sync` (#430) are near misses. Say what is covered |
| "jods draws 1,000 rows in 33 ms, Preact in 39 ms and Lit in 42 ms" | `docs/docs/benchmarks.md:9` | True for 5.0.1. For 5.0.4, which is on npm, 37.8 ms against 31.9 for Preact (#582). Probably true again with 5.0.5. Measure first |
| No row for lit-html on plain objects | `docs/docs/benchmarks.md` | It is our hardest rival, leaving it out looks bad |
| Limits "`{ store }` 5 kB", "`jods/element` 2.1 kB" | `AGENTS.md:113` | `.size-limit.json` says 3.45 and 3.1 kB |
| "The least code to review" | #484 | Never published. Keep it so |
| "People and agents write this often" | #443 | 0 of 78 |
| "the table app takes 6.3 kB instead of 10.1", "Undo in 0.6 kB, sync in 0.7 kB" | #304 | The page app that shipped with 5.0 is 8.3 kB. After the check: undo about 1 kB, sync 2 to 2.5 |
| "`jods/html` already builds 1,000 rows faster than Preact (#297)" | #306 | The first full benchmark said 34 against 32 ms (#304) |
| The formal models describe version 3.4.0 | #530 | Not true any more. `formal/README.md` names 5.0.4 |

**Places that contradict each other**

- **Valtio:** 8 times faster (#487), 10 (#488), 12 (#466), 6 (`benchmarks.md`). Different versions and tests. Only quote the last one.
- **`define(name, fn)`:** keep it out (#530, December 25, 16:27), include it for 5.0 (#371, three hours later), and it is not in the package. #466 still lists it as undecided. **Clay has to say which one is right.**
- **The stop rule:** #305 says stop, 5.0 went ahead for size, memory and simplicity. Fine, but #305 is still open and still says stop.
- **History:** 2.26 kB less (#553), 1,987 B alone, 269 B in an app (#565). The last one counts.
- **One engine for html:** 2.7 kB less was the estimate (#553). It got bigger and slower and was taken back (#582).
- **`{ store }` in 6.0:** "closer to 2.5 kB" and 2.65 to 2.70 kB, both in #553.
- **Tests passed:** rivals 96.1 and 99.3% in #472, 100% after eight unfair tests were fixed (#500). lit-html stays at 98.0. Use only the corrected ones.
- **`json()` in 5.0.0:** 21% slower on the docs page, about half as fast alone (#566 #567).
- **Delete wins:** planned for 4.6, then 5.0 (#398), then 6.0 (#562).

## 5. Open issues that could be closed

**Done or settled:** #305 (5.0 shipped, keep one line on many subscribers) · #304 (both benchmarks ran, rounds go on in #486) · #313 (learnings are written down) · #281 (batch is cheap, microtask is no) · #250 (5.0 has no previous state) · #272 (`Object.assign` works) · #356 (tags work since 4.0.1, only the release for 4.0.0 is missing) · #329 (decided) · #301 (left: an error when you write to a row of a copy) · #187 (no evidence, no work).

**Replaced by another:** #398 and #373 by #562 · #132 by #561 · #579 by #585 and #586 · #168 and #167 are the same · #174 by #484.

**One small thing left, better as a new short issue:** #428 (only `retries`) · #248 (source text is read only in development hints now) · #447 (`value=` shipped, `edit(todo)` is left) · #357 (needs a real Safari) · #34 (one sentence in the docs).

**Say the same, join them:** #173 with #316 (template problems) · #180 with #302 (wrong calls) · #202 with #387 and #343 (HTML from the server) · #177 with #487 (many subscribers) · #440 with #461 (items need names) · #511 with #431 (what persist tells the app).

**Later, with a label so that nobody picks them up:** #11, #425, #182, #238.

**Do not close, they are bugs:** #318, #430, #445, #517, #574, and the open lines of #316, #317 and #330.
