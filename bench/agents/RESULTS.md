# Results

## Eight tests were corrected on 2026-12-25

**The other libraries gain, jods gains nothing, and now it passes the fewest hidden tests.** In the small round it has 98.0%, together with lit-html, while Preact and React pass 100%. Over all 24 runs of jods 4.6.0 it is 98.3%, and Svelte, Vue, Angular and Solid pass 100% ([least/](./least/RESULTS.md)). What jods misses is in "packing": nearly every app fails "typing goes on while another tab changes the list". For a third of these apps, that test is [faster than a person](#one-more-test-is-too-fast-and-was-not-corrected).

Eight tests in "packing" and "orders" failed apps that were right. They came up when an app with Svelte, one with Vue and all four "packing" apps with Angular failed. So all 108 kept apps of these two tasks were scored again. The old numbers stay on this page, the new ones are next to them.

| Test | Why the old one was unfair |
| --- | --- |
| packing: keeps list, order, names and packed after a reload | It moved a row and clicked in the first row a few milliseconds later. A library that draws in the next frame still had the old row there |
| packing: keeps a change made right before the reload | It reloaded before such a library had shown and saved the change. No person is that fast |
| orders: an older answer that comes late does not replace the newer one | It held back every page of a search and answered only the first. An app that reads all pages before it shows them, which the API allows, waited forever |
| orders: an older search that fails late shows no error | The same |
| orders: shows that it is searching until the last search is answered | The same: "searching" was still true, because page 2 had no answer |
| orders: shows a failed search (with an error) and tries again | The same, after the second try |
| orders: shows a failed search (offline) and tries again | The same, after the second try |
| orders: typing a note goes on while stock and results change | The same: the results never came |

Now the first two wait until the page shows the change, and the other six hold back only the first page. **The tests still find mistakes:** all reference apps pass, and each planted mistake in [broken.mjs](./broken.mjs) is noticed. Four of the eight tests had no planted mistake of their own, so three mistakes were added. One of them saves a third of a second late, and is still noticed.

| Round | Version | Tests passed before | With the corrected tests |
| --- | --- | ---: | ---: |
| Small round | jods | 98.0% | 98.0% |
| | Preact | 96.1% | **100%** |
| | lit-html | 98.0% | 98.0% |
| | React | 99.3% | **100%** ¹ |
| Started again | jods, Preact, lit-html, React | 98.0%, 100%, 94.1%, 100% | the same |
| jods against jods | `jods`, `jods-both` | 98.4%, 97.3% | the same |
| Page for agents | `jods-npm`, `jods-page` | 97.4%, 98.7% | the same |
| Four more libraries | Svelte | 97.1% | **100%** |
| | Vue | 97.1% | **100%** |
| | Angular | 97.1% | **100%** |
| | Solid | 100% | 100% |

¹ Not through the eight tests. One app with React passed "typing goes on while another tab changes the list" this time. That test depends on timing for this app, see below. The apps with jods failed it again.

**No verdict changes.** In the small round jods was 2.0 points ahead of Preact and is now 2.0 points behind Preact and React. The rule says "stop" both times. 8 of the 108 apps have a new number, and no app fails a test that it passed before. Every app is in [rescored.json](./rescored.json), made with [rescore.mjs](./rescore.mjs). `summary.mjs` uses it with `--corrected`.

### One more test is too fast, and was not corrected

In all rounds, 21 of 26 "packing" apps with jods fail "typing goes on while another tab changes the list". The review of 2026-12-25 read the code of all 21:

- **8 apps: a mistake.** A batch stays open while a name is typed, so changes from the other tab are not shown
- **6 apps: a mistake.** The typed name is only in the field until it is left, so the next draw puts the old name back
- **7 apps: the test.** `persist()` saves 100 ms after the last letter, and the test changes the other tab before that. No person is that fast, and `persist()` saves at once when its tab is hidden, which does not happen in the test

One of the seven was tried with a wait of half a second, and passed. The others were only read. If all seven passed, jods would have 98.7% in the small round, ahead of lit-html, and 98.8% over the 24 runs, still behind the six others. `jods-both` would have 97.6%. `jods-npm` and `jods-page` would both have 98.7%, so the page would not help in the tests. The verdicts would be the same.

## Small round, 2026-12-24

36 builders with a smaller, cheaper model: 4 versions, 3 tasks, 3 runs, no changes. The text below is from that day, with the old tests, unless it says otherwise. The rules are in [README.md](./README.md#start-with-a-small-round). jods 4.6.0.

| | Tests passed | Corrected tests, 2026-12-25 | Output tokens | All tokens | Lines | Tokens of code |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| jods | 98.0% | 98.0% | 25,763 | 379,850 | 195 | 2,034 |
| Preact | 96.1% | 100% | 22,139 | 215,806 | 262 | 2,489 |
| lit-html on plain objects | 98.0% | 98.0% | 21,398 | 175,571 | 256 | 2,492 |
| React | 99.3% | 100% | 23,094 | 184,990 | 264 | 2,600 |

**`summary.mjs --first` says: stop, and drop "best for agents".** jods is 0.0 points ahead of plain objects (90% range -2.0 to 2.0) and needs 20% more output tokens (11 to 31% more).

Plain objects passed 98% here, although the model is a small one. So nobody could be 10 points ahead, and only fewer tokens could have saved the claim. The round shows that these tasks do not need the help of jods. It does not show that apps with jods have more bugs: the differences in tests are one to six failed tests of 153 for each version.

All apps build, with no type or console errors. The apps with jods have the fewest lines, about a quarter fewer, and 18 to 22% fewer tokens of code. Counted is the same for all: every `.ts` and `.tsx` file in `src/`, with comments, without CSS and packages. Without comments it is 15 to 23% fewer tokens. Most of it comes from "packing" (42 to 46% fewer lines, with undo and two tabs built in). In "orders", which uses nothing built in, it is 8 to 12%. That was not what this round decides, and the pass line for "smaller code bases" needs the runs with a change.

### What went wrong

- **jods, "packing", 3 of 3:** "typing goes on while another tab changes the list" fails, each time for another reason, as far as the code and the error show. One app kept a batch open while a name was typed, so changes from the other tab waited too. One kept the typed name only in the field until it was left, and the next draw put the old name back. In the third, `persist()` saves a moment after typing, and the other tab probably wrote its older list over it before that. That third one passes when the test waits half a second after typing (tried on a copy)
- **lit-html, "orders", 1 of 3:** a missing `update()` after typing the email, so "Send order" stayed disabled
- **Preact, "orders", 1 of 3:** six tests around search. The app was right and the tests were not: 17 of 17 with the corrected tests
- **React, "packing", 1 of 3:** the same test as jods. It passed before the test was changed and when the app was tested again, so it depends on timing. On 2026-12-25 it passed too
- 8 of 9 builders with jods looked into `node_modules/jods`, mostly to read the types. Of the other 27, six looked there, nearly all only at file names or `package.json`.
- **Why "all tokens" of jods is double:** each round sends everything so far again, and jods needed 11 rounds on average, lit-html 7. Counted in the transcripts, reading in `node_modules` is about 60% of the difference to lit-html (the rounds for it, and what was read, sent again in later rounds). The rounds to repair type errors are about 15%. The rest is other extra rounds. Most of these tokens come from the cache, so in money jods costs 39% more than lit-html, not double
- 4 of 9 builders with jods named a method `remove`. An element already has one, so the type check failed and they renamed it

### One test was changed after the runs

The two-tab test counted the rows of the second tab before the saved list was there. One app with jods failed there for the wrong reason. The test now waits for the list, and all "packing" apps were scored again. That app fails a line later, and one app with React went from 17 to 16. The test can still be faster than a person who changes tabs. That was left alone, because the results were known by then. Without the two failures that depend on this, jods would have 98.7% and React 100%, and the verdict would be the same.

### Every run

| Version | Task | Tests passed | Output tokens | All tokens | Lines | Seconds |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| jods | packing | 16/17 | 29,653 | 396,464 | 163 | 129 |
| jods | packing | 16/17 | 22,727 | 478,894 | 118 | 101 |
| jods | packing | 16/17 | 21,093 | 571,139 | 101 | 93 |
| jods | orders | 17/17 | 29,284 | 341,317 | 257 | 124 |
| jods | orders | 17/17 | 25,374 | 274,399 | 303 | 106 |
| jods | orders | 17/17 | 25,480 | 178,658 | 273 | 107 |
| jods | timers | 17/17 | 25,850 | 272,774 | 178 | 110 |
| jods | timers | 17/17 | 25,117 | 340,758 | 196 | 106 |
| jods | timers | 17/17 | 27,292 | 564,249 | 168 | 117 |
| preact | packing | 17/17 | 17,320 | 164,093 | 221 | 72 |
| preact | packing | 17/17 | 23,334 | 128,408 | 223 | 97 |
| preact | packing | 17/17 | 21,700 | 171,044 | 213 | 92 |
| preact | orders | 11/17 (corrected tests: 17/17) | 30,429 | 539,583 | 339 | 128 |
| preact | orders | 17/17 | 25,236 | 247,863 | 317 | 107 |
| preact | orders | 17/17 | 28,199 | 158,642 | 289 | 117 |
| preact | timers | 17/17 | 15,155 | 182,048 | 286 | 64 |
| preact | timers | 17/17 | 19,332 | 164,106 | 238 | 81 |
| preact | timers | 17/17 | 18,545 | 186,466 | 235 | 78 |
| lit-html | packing | 17/17 | 24,313 | 217,566 | 223 | 102 |
| lit-html | packing | 17/17 | 25,910 | 233,099 | 248 | 110 |
| lit-html | packing | 17/17 | 23,259 | 142,555 | 232 | 99 |
| lit-html | orders | 14/17 | 22,120 | 129,183 | 330 | 93 |
| lit-html | orders | 17/17 | 21,410 | 127,065 | 278 | 90 |
| lit-html | orders | 17/17 | 22,155 | 236,931 | 301 | 92 |
| lit-html | timers | 17/17 | 20,916 | 219,930 | 226 | 87 |
| lit-html | timers | 17/17 | 20,936 | 170,234 | 259 | 89 |
| lit-html | timers | 17/17 | 11,563 | 103,576 | 211 | 50 |
| react | packing | 17/17 | 21,337 | 144,024 | 212 | 89 |
| react | packing | 16/17 (2026-12-25: 17/17) | 30,213 | 248,598 | 248 | 126 |
| react | packing | 17/17 | 17,431 | 164,792 | 237 | 76 |
| react | orders | 17/17 | 26,597 | 208,073 | 289 | 110 |
| react | orders | 17/17 | 31,355 | 231,039 | 336 | 128 |
| react | orders | 17/17 | 21,559 | 128,630 | 279 | 88 |
| react | timers | 17/17 | 25,194 | 189,137 | 255 | 104 |
| react | timers | 17/17 | 15,640 | 145,557 | 289 | 65 |
| react | timers | 17/17 | 18,519 | 205,057 | 227 | 77 |

### The twelve runs that were started again

They do not count, see the README. The run with ⚠ took the shell for closed after a denied command and never ran the type check. It is the reason for starting again. Its app passed everything, so starting again did not help jods in the tests. In the twelve, jods has 98.0%, Preact 100%, lit-html 94.1%, React 100%. There jods is 3.9 points ahead of lit-html, but needs 48% more output tokens, so the rule would say the same.

| Version | Task | Tests passed | Output tokens | All tokens | Lines | Seconds |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| jods | packing | 16/17 | 23,994 | 486,860 | 142 | 108 |
| jods | orders ⚠ | 17/17 | 34,630 | 487,367 | 248 | 147 |
| jods | timers | 17/17 | 30,694 | 540,387 | 254 | 133 |
| preact | packing | 17/17 | 17,259 | 140,850 | 219 | 74 |
| preact | orders | 17/17 | 29,669 | 167,135 | 300 | 125 |
| preact | timers | 17/17 | 20,556 | 169,180 | 241 | 87 |
| lit-html | packing | 17/17 | 19,048 | 129,740 | 221 | 81 |
| lit-html | orders | 14/17 | 25,275 | 139,178 | 243 | 106 |
| lit-html | timers | 17/17 | 16,016 | 139,143 | 249 | 67 |
| react | packing | 17/17 | 19,867 | 170,133 | 248 | 85 |
| react | orders | 17/17 | 25,408 | 150,680 | 301 | 104 |
| react | timers | 17/17 | 20,814 | 155,759 | 263 | 87 |

## jods against jods, 2026-12-24

Does a short form, ``define("todo-app", () => html`...`)``, help agents? 30 builders with the same smaller model: 2 versions, 3 tasks, 5 runs, no changes. The rules and the pass line are in [README.md](./README.md#jods-against-jods-does-a-short-form-help).

| | Tests passed | Output tokens | All tokens | Lines | Tokens of code |
| --- | ---: | ---: | ---: | ---: | ---: |
| `jods`, classes only | 98.4% | 27,308 | 449,872 | 191 | 2,026 |
| `jods-both`, with the short form | 97.3% | 24,513 | 415,128 | 177 | 1,990 |

**`summary.mjs --short` says: do not merge the short form for now.** It is close:

- Tests: 1.2 points lower (90% range 2.7 lower to 0.4 higher). At most 1 was allowed, so this line is missed
- Output tokens: 10.2% fewer (1.7 to 18.0). This line is passed
- Tokens of code: 1.7% fewer (4.5% more to 7.5% fewer), so no clear difference

The tests differ by three: 4 failed with classes only, 7 with the short form, of 255 each.

### What happened

- **13 of 15 builders with the short form used it,** for the whole page. The other two wrote one class for the whole page. Nobody used both in one app, and only one app has more than one component. So this round says little about small components that only show something, which the short form was meant for
- **All failures are in "packing".** Two apps with the short form move a row with two `splice()` calls and no `batch()`, so one undo takes back only half of the move. That fails two tests each. That code would look the same in a class, so this may be chance, but five runs of a task cannot show it. The 90% range of the difference in tests includes 0
- "Typing goes on while another tab changes the list" fails in 4 of 5 apps with classes only and in 3 of 5 with the short form, as in the small round
- With classes only, 2 of 15 builders named a method `remove`, which clashes with the element's own. With the short form this happened to none
- All apps build, with no type or console errors. Nobody read outside of the own folder or put code next to `src/`

The round was started again once before anything was scored, see the README. The ten runs from before are kept and not scored.

### Every run of jods against jods

| Version | Task | Written as | Tests passed | Output tokens | Lines | Tokens of code | Seconds |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| jods | packing | class | 17/17 | 24,586 | 120 | 1,544 | 105 |
| jods | packing | class | 16/17 | 36,339 | 161 | 1,731 | 160 |
| jods | packing | class | 16/17 | 23,802 | 136 | 1,600 | 104 |
| jods | packing | class | 16/17 | 31,363 | 112 | 1,498 | 141 |
| jods | packing | class | 16/17 | 21,883 | 108 | 1,249 | 96 |
| jods | orders | class | 17/17 | 27,637 | 272 | 2,456 | 117 |
| jods | orders | class | 17/17 | 23,781 | 257 | 2,805 | 101 |
| jods | orders | class | 17/17 | 28,608 | 241 | 2,505 | 120 |
| jods | orders | class | 17/17 | 28,984 | 275 | 2,608 | 122 |
| jods | orders | class | 17/17 | 30,896 | 237 | 2,332 | 128 |
| jods | timers | class | 17/17 | 32,184 | 152 | 1,912 | 134 |
| jods | timers | class | 17/17 | 26,707 | 192 | 2,009 | 113 |
| jods | timers | class | 17/17 | 23,599 | 180 | 1,973 | 99 |
| jods | timers | class | 17/17 | 21,492 | 205 | 2,020 | 93 |
| jods | timers | class | 17/17 | 27,756 | 215 | 2,145 | 118 |
| jods-both | packing | short form | 16/17 | 17,165 | 110 | 1,280 | 73 |
| jods-both | packing | class | 16/17 | 31,247 | 184 | 1,968 | 134 |
| jods-both | packing | short form | 14/17 | 24,308 | 156 | 1,480 | 105 |
| jods-both | packing | short form | 15/17 | 24,444 | 108 | 1,314 | 106 |
| jods-both | packing | short form | 17/17 | 21,789 | 97 | 1,253 | 95 |
| jods-both | orders | short form | 17/17 | 29,917 | 298 | 2,983 | 132 |
| jods-both | orders | short form | 17/17 | 30,261 | 205 | 2,361 | 126 |
| jods-both | orders | short form | 17/17 | 20,761 | 212 | 2,259 | 84 |
| jods-both | orders | short form | 17/17 | 27,305 | 165 | 2,321 | 115 |
| jods-both | orders | class | 17/17 | 23,488 | 253 | 2,771 | 101 |
| jods-both | timers | short form | 17/17 | 21,394 | 152 | 1,709 | 92 |
| jods-both | timers | short form | 17/17 | 21,586 | 194 | 1,918 | 91 |
| jods-both | timers | short form | 17/17 | 26,969 | 204 | 2,314 | 111 |
| jods-both | timers | short form | 17/17 | 22,311 | 172 | 1,917 | 95 |
| jods-both | timers | short form | 17/17 | 24,750 | 150 | 2,008 | 106 |

## jods 4.7.0 without and with a page for agents, 2026-12-25

Does `AGENTS.d.ts` in the package, with pointers to it, save tokens? 36 builders with the same smaller model: 2 versions, 3 tasks, 6 runs, no changes. The rules and the line are in [README.md](./README.md#jods-470-against-itself-does-a-page-for-agents-save-tokens).

| | Tests passed | Output tokens | All tokens | Rounds | Lines |
| --- | ---: | ---: | ---: | ---: | ---: |
| `jods-npm`, as npm has it | 97.4% | 28,006 | 447,811 | 12.7 | 191 |
| `jods-page`, with the new files | 98.7% | 25,581 | 391,589 | 11.6 | 190 |

**`summary.mjs --page` says: not reached.**

- All tokens: 12.6% fewer (90% range 1.9 to 22.6). At least 25% was asked for, so this line is missed
- The range does not include 0. This line is passed
- Tests: 1.3 points higher (0.3 to 2.6 higher). This line is passed

### What builders looked up before, in the 39 runs of jods 4.6.0

This is what the page was made from.

1. The files of the project, then a list of the package (6,600 characters of file names) and in 23 runs its `package.json` (13,500 characters, nearly all of it `exports`). `README.md` of the package was in the list, and nobody opened it
2. The type files, several at once. Those who used the Read tool (26 runs) opened 9 in the middle case: most often `element/index`, `persist/local`, `html/index`, `persist/web-storage`, `history/index` and `index`, 900 to 4,100 characters each
3. 17 runs went on in the compiled JavaScript, 43 calls in all, because the types did not answer a question. 11 runs: what does `persist()` do with damaged data and a full storage? 5 runs: when does a render overwrite `.value`? 3 runs: what is one step for `history()`?
4. 6 runs then named a method `remove`, which is a type error, and had to rename it

### What changed with the page

- **Agents do open it.** 16 of 18 read it and one more searched in it, in round 3 to 6. `USAGE.md`, which is in both packages, was read by none of the 18 without a pointer to it, and by 2 with one
- **They read less else.** 37 type files opened instead of 85, and 9 of 18 opened none besides the page. 3 builders looked into the compiled JavaScript instead of 9, with 12 calls instead of 31
- **`remove` as a method:** 2 of 18 instead of 5 of 18. Both had read on the page that it does not work
- **But only one round less.** Many opened the page together with the type files, or after them, so what they read is nearly as long as before (23,500 characters instead of 24,500). Each round sends everything before it again, so the number of rounds decides
- **Not the same everywhere.** "packing" needed 23% fewer tokens, "orders" 15% fewer, "timers" 8% more. Six runs are too few to say something about one task
- **What the page did not answer:** how one undo step can last longer than a pause in typing. It says that a pause of a second ends the step, but not that `beginBatch()` and `commitBatch()` keep it open. Five of the six builders of "packing" read on about that in the types or the code of `history()`, one of them for seven rounds. This is still open. The app draws nothing while such a batch is open, so it is no simple answer
- **`npm` in the wrong folder:** 5 and 6 of 18 went into `node_modules/jods` with `cd`, stayed there, and `npm run check` failed. That costs one or two rounds and has nothing to do with the page

**After the round** a review found two sentences on the page that were not right, and they are changed: a method `remove()` without parameters is no type error, and a selected row should be kept by its id. So the page in the package is not word for word the one that was measured.

### Tests

8 failed tests without the page and 4 with it, of 306 each, all in "packing". "Typing goes on while another tab changes the list" fails in 6 of 6 and 4 of 6 apps. The other two are from one app without the page, which moves a row in two steps, so one undo takes back half of it. That is too little to say that the page makes apps better.

All apps build, with no type or console errors. Nobody read outside of the own folder or put code next to `src/`. No run was thrown away or done again. The builders ran three at a time, scoring waited until the load of the machine was below 2.

### Every run without and with the page

"Page" is the round in which the page was read. One of the two that did not read it searched in it.

| Version | Task | Tests passed | All tokens | Output tokens | Rounds | Page | Lines | Seconds |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jods-npm | packing | 16/17 | 579,132 | 27,458 | 16 | - | 125 | 123 |
| jods-npm | packing | 16/17 | 648,411 | 22,227 | 18 | - | 112 | 102 |
| jods-npm | packing | 14/17 | 532,532 | 24,938 | 14 | - | 107 | 112 |
| jods-npm | packing | 16/17 | 612,208 | 30,112 | 16 | - | 147 | 133 |
| jods-npm | packing | 16/17 | 747,584 | 30,545 | 18 | - | 164 | 139 |
| jods-npm | packing | 16/17 | 585,270 | 29,610 | 17 | - | 164 | 132 |
| jods-npm | orders | 17/17 | 394,255 | 31,196 | 11 | - | 285 | 130 |
| jods-npm | orders | 17/17 | 328,253 | 28,752 | 10 | - | 253 | 122 |
| jods-npm | orders | 17/17 | 261,576 | 23,943 | 9 | - | 271 | 105 |
| jods-npm | orders | 17/17 | 443,539 | 30,254 | 13 | - | 185 | 129 |
| jods-npm | orders | 17/17 | 259,000 | 20,386 | 9 | - | 270 | 87 |
| jods-npm | orders | 17/17 | 401,813 | 28,702 | 12 | - | 232 | 127 |
| jods-npm | timers | 17/17 | 483,807 | 34,921 | 13 | - | 172 | 153 |
| jods-npm | timers | 17/17 | 303,898 | 29,334 | 9 | - | 210 | 123 |
| jods-npm | timers | 17/17 | 329,484 | 23,758 | 11 | - | 183 | 103 |
| jods-npm | timers | 17/17 | 253,093 | 29,605 | 8 | - | 207 | 127 |
| jods-npm | timers | 17/17 | 539,961 | 31,475 | 14 | - | 203 | 131 |
| jods-npm | timers | 17/17 | 356,780 | 26,885 | 11 | - | 150 | 115 |
| jods-page | packing | 17/17 | 663,190 | 22,836 | 21 | 3 | 111 | 104 |
| jods-page | packing | 16/17 | 579,254 | 30,460 | 14 | 5 | 159 | 131 |
| jods-page | packing | 16/17 | 298,000 | 15,954 | 10 | 5 | 120 | 69 |
| jods-page | packing | 17/17 | 364,591 | 26,592 | 12 | 4 | 132 | 116 |
| jods-page | packing | 16/17 | 473,348 | 29,576 | 13 | 5 | 135 | 131 |
| jods-page | packing | 16/17 | 460,209 | 20,772 | 13 | 5 | 124 | 93 |
| jods-page | orders | 17/17 | 252,597 | 23,748 | 9 | 4 | 244 | 102 |
| jods-page | orders | 17/17 | 266,485 | 23,734 | 9 | 4 | 223 | 102 |
| jods-page | orders | 17/17 | 294,548 | 26,329 | 9 | 4 | 250 | 113 |
| jods-page | orders | 17/17 | 371,246 | 25,738 | 11 | - | 226 | 110 |
| jods-page | orders | 17/17 | 295,046 | 29,938 | 10 | 6 | 253 | 125 |
| jods-page | orders | 17/17 | 288,138 | 27,725 | 9 | 4 | 242 | 122 |
| jods-page | timers | 17/17 | 499,970 | 29,732 | 13 | 6 | 211 | 129 |
| jods-page | timers | 17/17 | 269,846 | 24,230 | 8 | 3 | 217 | 105 |
| jods-page | timers | 17/17 | 488,309 | 25,543 | 14 | - | 182 | 112 |
| jods-page | timers | 17/17 | 552,458 | 24,716 | 14 | 6 | 183 | 109 |
| jods-page | timers | 17/17 | 274,802 | 24,634 | 9 | 5 | 203 | 104 |
| jods-page | timers | 17/17 | 356,573 | 28,192 | 11 | 3 | 205 | 118 |

## Round 1: the guide with four new tasks, 2026-12-25

Does the guide `AGENTS.d.ts` help with apps it was not written for ([#486](https://github.com/clamstew/jods/issues/486))? 80 builders with the same small model: jods 4.7.1 without and with the guide, 4 new tasks, 10 runs each. The rules and the lines are in [README.md](./README.md#round-1-does-the-guide-help-with-apps-it-does-not-know).

**`summary.mjs --round` says: the guide helps with new apps.** It saves tokens. It does not show better apps.

- All tokens: 21.5% fewer (90% range 11.1 to 30.9). At least 10%, and a range above 0, were asked for
- Tests: 2.3 points higher (-0.4 to 7.2). At most 1 point lower was allowed. **All of this comes from one app** without the guide that failed all 17 tests. Without that app it is 99.6% and 99.5%. In both versions, 36 of 40 apps passed everything

How far to trust it:

- A round like this can be wrong. In the simulation from before, a guide without any effect got "helps" in 4 to 7% of the rounds, and ended as "not shown" in 35 to 52%
- **Expensive runs count a lot.** With the middle run of each task instead of the average, it is 13 to 14%, and the range starts at about 0. Without the most expensive and the cheapest run of each version and task it is 18.3% (about 7 to 30). Leaving out any single run gives 18.5 to 23.7%. Those were counted afterwards and have no vote
- **The price falls less than the tokens.** 82% of all tokens are read from the cache, at a tenth of the price. By the price that `claude` reports, a run is 12.4% cheaper (7.1 to 17.3). That was counted afterwards too
- The plan says that each task counts the same. For tokens, the script compares the averages of all tasks, so a longer task counts a little more. Counted strictly by the sentence, it is 20.9% (about 9 to 30), with the same verdict
- "The guide" is the whole change: the page, the pointers to it and longer comments in the type files
- **What it does not show:** other models, larger apps, changes to an app that is there already, and people. It is one model and four new apps of a few hundred lines. The author of the guide ran the round. The numbers cannot be compared with the 12.6% above, because these builders started with less

| | Tests passed | All tokens | Output tokens | Rounds | Files opened | Lines | Tokens of code | JS, gzip |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `jods-without` | 97.1% | 619,378 | 43,007 | 14.4 | 7.7 | 296 | 3,306 | 8,570 B |
| `jods-with` | 99.5% | 486,092 | 38,457 | 12.2 | 5.5 | 279 | 3,119 | 8,837 B |

Each task, without / with the guide. Ten runs are too few for a verdict about one task, and for "repairs" and "bikes" the range includes 0:

| Task | Tests passed | All tokens | Fewer (90% range) | Rounds | Lines |
| --- | ---: | ---: | ---: | ---: | ---: |
| camp | 100.0 / 98.3% | 721,478 / 493,004 | 31.7% (15 to 45) | 14.7 / 11.6 | 379 / 359 |
| repairs | 98.9 / 100.0% | 590,034 / 482,018 | 18.3% (-9 to 38) | 13.9 / 13.0 | 245 / 235 |
| bikes | 99.5 / 99.5% | 586,487 / 522,484 | 10.9% (-17 to 33) | 14.2 / 12.2 | 262 / 264 |
| concert | 90.0 / 100.0% | 579,512 / 446,863 | 22.9% (6 to 37) | 14.8 / 11.8 | 298 / 259 |

### What changed with the guide

- 39 of 40 opened it, most in round 3 or 4. The one that did not was the most expensive with the guide. So nobody can say here whether builders save as much without opening it
- 6 of 40 looked into the compiled JavaScript, instead of 22 of 40
- 2.2 rounds fewer. Each round sends everything before it again, so that is probably most of the saving
- **They write in another way.** 23 of 40 draw the page themselves, called by `subscribe()`, instead of 3. Without the guide, 16 used `onUpdate()`, with it 1. The guide shows `subscribe()` and does not name `onUpdate()`. `JodsElement` is used by 12 in both
- Apps with the guide are 3% larger, probably because more of them load `jods/html` or `jods/element`: 23 instead of 17

### What they still look up

After the guide, 34 of the 39 looked for more in the package. Counted by words in their commands, so the numbers are not exact:

1. **Which entries and files are there?** 25 of 39 list `dist` or `exports`
2. **`USAGE.md`:** 24 of 39. The guide sends them there
3. **`store()` and `subscribe()`:** 22 of 39. What are the types, when is a subscriber called, also for a change inside of a row?

Then the types of `jods/html`: 20 of 39. 12 apps use its `render()`, which the guide does not name.

### Failed tests

Without the guide 20 failed tests in 4 apps, with it 4 in 4 apps.

| Version | Task | Failed | Why |
| --- | --- | ---: | --- |
| jods-without | concert | 17 | `const timeline = computed(...)` outside of a store, then `timeline.rows` instead of `timeline().rows`. **The type check accepts that**, and the timetable is never drawn |
| jods-without | repairs | 1 | Draws in `onUpdate()`, which runs after each single write to something it has read. The first write puts the old rows back, just after they were removed |
| jods-without | repairs | 1 | "Try again" is there, the message that loading failed is not |
| jods-without | bikes | 1 | Leaving the price field draws the list again, so the click on a bike that ended the typing is lost. The second click works |
| jods-with | camp | 1 | Waits for the next draw to set the focus. The message is there already, so nothing changes, and `subscribe()` is not called |
| jods-with | camp | 1 | Checks the age at each key. On the way to 15 there is a 1, and the activity is taken away |
| jods-with | camp | 1 | No "Back" at the last step |
| jods-with | bikes | 1 | A click on a link with Ctrl is stopped too, so there is no new tab |

**No sentence of the guide is wrong in these apps.** But it leads to `subscribe()` without saying when it is called: at once after each single write to something it has read, and not when the value stays the same. That would have helped in the first "camp" app. The mistake with `computed()` is on the guide ("Only a computed() outside of a store is called"), and no app with the guide has it. Only one app without the guide has such a `computed()` at all, so this proves nothing.

### What to change, in the order of #486

1. **jods:** the type of a `computed()` outside of a store should not accept `timeline.rows`, or jods should say something when it is read
2. **The guide:** when `subscribe()` is called, and `render()` of `jods/html`, in place of something else
3. Then a second round with other tasks

### Only a hint: a larger model

16 builders with a larger current model from the same maker, 2 for each version and task. **Two runs say little, so there is no verdict and no claim.**

| | Tests passed | All tokens | Output tokens | Rounds | Files opened | Lines |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `jods-without` | 100% | 263,613 | 12,753 | 8.2 | 6.4 | 251 |
| `jods-with` | 100% | 215,150 | 12,336 | 7.2 | 5.1 | 248 |

- All 16 apps pass every test, with less than half of the tokens of the small model
- 18.4% fewer tokens with the guide, but the range includes 0 (-0.1 to 34.5), and in "concert" it was 16% more
- **Only 3 of 8 opened the guide.** All 8 read `USAGE.md`, and all 8 looked into the compiled JavaScript, as without it. Against the average of the same tasks without the guide, the 5 that did not open it needed 23% fewer tokens, and the 3 that did 8% fewer. So the page cannot be the main reason here, and all of it can be chance

### How it was done

- No builder failed to start, none was repeated, none reached the 40 minutes. All apps build, with no type errors at the end
- The machine was busy with other work while they built. That changes seconds, not tokens or tests. The scoring had a quiet machine
- Nobody looked at tokens or tests before the last of the 96 had ended
- After a builder had ended, its `node_modules` was replaced by a link to the same packages, to save disk space. In 10 folders something was in there that was not from us (an empty folder of Vite), so they were left as they were
- `summary.mjs` names six runs that looked at files with `../`. They were in `node_modules/jods` or `node_modules/typescript` of their own folder
- **Found afterwards:** scoring left the compiled hidden tests in `/tmp/playwright-transform-cache-0`, where a later builder could have read them. All 273 transcripts that we have, from all rounds, with 4,955 tool calls, were checked: no builder has named that folder, a test or any other path outside of its own folder

### Every run of round 1

"Guide" is the round in which it was opened. "Files opened" are those of the jods package.

| Version | Task | Tests passed | All tokens | Output tokens | Rounds | Guide | Files opened | Lines | Seconds |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jods-without | camp | 18/18 | 497,989 | 48,428 | 12 | - | 10 | 394 | 205 |
| jods-without | camp | 18/18 | 507,163 | 48,308 | 11 | - | 6 | 354 | 208 |
| jods-without | camp | 18/18 | 528,024 | 39,529 | 13 | - | 7 | 366 | 175 |
| jods-without | camp | 18/18 | 623,790 | 58,409 | 12 | - | 8 | 342 | 254 |
| jods-without | camp | 18/18 | 639,025 | 50,938 | 14 | - | 9 | 331 | 221 |
| jods-without | camp | 18/18 | 660,538 | 44,421 | 14 | - | 5 | 313 | 191 |
| jods-without | camp | 18/18 | 661,021 | 54,563 | 15 | - | 7 | 465 | 238 |
| jods-without | camp | 18/18 | 818,252 | 53,221 | 15 | - | 7 | 347 | 230 |
| jods-without | camp | 18/18 | 1,117,379 | 55,449 | 20 | - | 3 | 438 | 236 |
| jods-without | camp | 18/18 | 1,161,596 | 57,646 | 21 | - | 8 | 441 | 238 |
| jods-without | repairs | 19/19 | 374,400 | 30,562 | 11 | - | 6 | 191 | 137 |
| jods-without | repairs | 19/19 | 380,712 | 31,916 | 11 | - | 7 | 196 | 140 |
| jods-without | repairs | 18/19 | 384,883 | 35,087 | 10 | - | 6 | 273 | 154 |
| jods-without | repairs | 19/19 | 409,035 | 26,084 | 12 | - | 5 | 203 | 118 |
| jods-without | repairs | 19/19 | 456,997 | 33,953 | 15 | - | 9 | 271 | 150 |
| jods-without | repairs | 19/19 | 532,784 | 41,673 | 12 | - | 8 | 252 | 180 |
| jods-without | repairs | 19/19 | 647,897 | 38,153 | 15 | - | 7 | 286 | 162 |
| jods-without | repairs | 19/19 | 648,333 | 39,678 | 14 | - | 4 | 240 | 170 |
| jods-without | repairs | 19/19 | 650,578 | 51,179 | 14 | - | 10 | 284 | 217 |
| jods-without | repairs | 18/19 | 1,414,724 | 56,205 | 25 | - | 14 | 255 | 249 |
| jods-without | bikes | 19/19 | 337,950 | 43,008 | 10 | - | 7 | 228 | 184 |
| jods-without | bikes | 19/19 | 415,011 | 43,763 | 11 | - | 8 | 284 | 185 |
| jods-without | bikes | 19/19 | 505,472 | 43,793 | 12 | - | 6 | 237 | 184 |
| jods-without | bikes | 19/19 | 511,696 | 35,026 | 13 | - | 8 | 233 | 145 |
| jods-without | bikes | 19/19 | 521,605 | 33,409 | 13 | - | 6 | 284 | 144 |
| jods-without | bikes | 19/19 | 540,276 | 39,836 | 15 | - | 13 | 265 | 173 |
| jods-without | bikes | 19/19 | 541,035 | 39,914 | 13 | - | 9 | 337 | 174 |
| jods-without | bikes | 19/19 | 769,314 | 45,247 | 17 | - | 12 | 229 | 195 |
| jods-without | bikes | 19/19 | 841,318 | 37,151 | 19 | - | 5 | 288 | 160 |
| jods-without | bikes | 18/19 | 881,190 | 43,609 | 19 | - | 8 | 234 | 194 |
| jods-without | concert | 0/17 | 307,755 | 37,440 | 9 | - | 6 | 273 | 162 |
| jods-without | concert | 17/17 | 378,570 | 34,561 | 11 | - | 7 | 301 | 143 |
| jods-without | concert | 17/17 | 514,376 | 36,020 | 13 | - | 11 | 211 | 157 |
| jods-without | concert | 17/17 | 525,460 | 36,515 | 17 | - | 7 | 317 | 156 |
| jods-without | concert | 17/17 | 532,877 | 51,172 | 15 | - | 10 | 257 | 221 |
| jods-without | concert | 17/17 | 544,047 | 41,181 | 14 | - | 4 | 319 | 175 |
| jods-without | concert | 17/17 | 544,609 | 45,976 | 16 | - | 9 | 350 | 193 |
| jods-without | concert | 17/17 | 625,885 | 46,372 | 15 | - | 10 | 327 | 197 |
| jods-without | concert | 17/17 | 871,941 | 43,647 | 18 | - | 5 | 306 | 187 |
| jods-without | concert | 17/17 | 949,605 | 47,228 | 20 | - | 10 | 322 | 212 |
| jods-with | camp | 18/18 | 244,251 | 37,730 | 8 | 4 | 3 | 336 | 155 |
| jods-with | camp | 17/18 | 362,744 | 48,794 | 10 | 4 | 6 | 312 | 206 |
| jods-with | camp | 18/18 | 383,632 | 41,406 | 10 | 3 | 2 | 353 | 174 |
| jods-with | camp | 18/18 | 410,567 | 45,869 | 10 | 4 | 7 | 359 | 194 |
| jods-with | camp | 17/18 | 468,467 | 41,882 | 13 | 3 | 5 | 345 | 179 |
| jods-with | camp | 17/18 | 530,510 | 39,558 | 13 | 3 | 6 | 321 | 173 |
| jods-with | camp | 18/18 | 570,782 | 57,999 | 11 | 4 | 2 | 438 | 248 |
| jods-with | camp | 18/18 | 594,716 | 37,197 | 14 | 4 | 5 | 363 | 161 |
| jods-with | camp | 18/18 | 666,189 | 47,579 | 14 | 4 | 7 | 378 | 205 |
| jods-with | camp | 18/18 | 698,177 | 51,022 | 13 | 4 | 7 | 385 | 221 |
| jods-with | repairs | 19/19 | 253,692 | 22,558 | 10 | 5 | 5 | 225 | 98 |
| jods-with | repairs | 19/19 | 379,341 | 35,542 | 11 | 3 | 5 | 251 | 156 |
| jods-with | repairs | 19/19 | 451,115 | 33,956 | 13 | 3 | 10 | 191 | 146 |
| jods-with | repairs | 19/19 | 458,375 | 30,848 | 13 | 3 | 8 | 224 | 137 |
| jods-with | repairs | 19/19 | 463,872 | 32,060 | 13 | 4 | 3 | 260 | 137 |
| jods-with | repairs | 19/19 | 469,469 | 29,934 | 14 | 4 | 7 | 258 | 130 |
| jods-with | repairs | 19/19 | 508,235 | 42,721 | 12 | 7 | 6 | 249 | 189 |
| jods-with | repairs | 19/19 | 510,939 | 36,456 | 13 | 5 | 4 | 192 | 157 |
| jods-with | repairs | 19/19 | 573,674 | 37,893 | 13 | 3 | 4 | 261 | 165 |
| jods-with | repairs | 19/19 | 751,472 | 45,365 | 18 | 4 | 5 | 242 | 199 |
| jods-with | bikes | 19/19 | 225,345 | 35,781 | 7 | 3 | 3 | 226 | 148 |
| jods-with | bikes | 19/19 | 257,951 | 32,376 | 8 | 4 | 2 | 308 | 138 |
| jods-with | bikes | 19/19 | 339,439 | 35,974 | 10 | 3 | 3 | 233 | 155 |
| jods-with | bikes | 19/19 | 366,815 | 40,100 | 9 | 3 | 6 | 241 | 167 |
| jods-with | bikes | 19/19 | 456,071 | 31,104 | 12 | 3 | 5 | 296 | 137 |
| jods-with | bikes | 18/19 | 525,453 | 38,086 | 12 | 3 | 7 | 219 | 161 |
| jods-with | bikes | 19/19 | 632,071 | 35,315 | 14 | 3 | 3 | 260 | 151 |
| jods-with | bikes | 19/19 | 655,175 | 37,095 | 15 | 3 | 6 | 262 | 162 |
| jods-with | bikes | 19/19 | 756,121 | 44,304 | 18 | 5 | 15 | 288 | 187 |
| jods-with | bikes | 19/19 | 1,010,402 | 47,821 | 17 | - | 6 | 309 | 204 |
| jods-with | concert | 17/17 | 301,644 | 31,197 | 9 | 3 | 3 | 294 | 136 |
| jods-with | concert | 17/17 | 330,210 | 30,628 | 9 | 3 | 6 | 222 | 132 |
| jods-with | concert | 17/17 | 350,285 | 42,075 | 10 | 4 | 6 | 224 | 179 |
| jods-with | concert | 17/17 | 377,562 | 37,250 | 11 | 4 | 7 | 308 | 156 |
| jods-with | concert | 17/17 | 399,180 | 33,368 | 11 | 4 | 3 | 284 | 144 |
| jods-with | concert | 17/17 | 511,450 | 33,629 | 14 | 3 | 5 | 243 | 143 |
| jods-with | concert | 17/17 | 527,541 | 43,887 | 12 | 3 | 4 | 344 | 188 |
| jods-with | concert | 17/17 | 548,710 | 37,538 | 14 | 3 | 10 | 212 | 163 |
| jods-with | concert | 17/17 | 555,336 | 39,852 | 14 | 8 | 7 | 212 | 172 |
| jods-with | concert | 17/17 | 566,715 | 34,546 | 14 | 6 | 4 | 246 | 151 |

The larger model:

| Version | Task | Tests passed | All tokens | Output tokens | Rounds | Guide | Files opened | Lines | Seconds |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jods-without | camp | 18/18 | 252,836 | 12,559 | 8 | - | 5 | 275 | 87 |
| jods-without | camp | 18/18 | 283,063 | 15,232 | 9 | - | 7 | 356 | 104 |
| jods-without | repairs | 19/19 | 265,455 | 13,276 | 9 | - | 7 | 265 | 96 |
| jods-without | repairs | 19/19 | 290,211 | 16,659 | 10 | - | 12 | 285 | 114 |
| jods-without | bikes | 19/19 | 219,273 | 10,692 | 7 | - | 3 | 209 | 73 |
| jods-without | bikes | 19/19 | 406,377 | 11,724 | 11 | - | 8 | 207 | 81 |
| jods-without | concert | 17/17 | 148,628 | 10,157 | 5 | - | 4 | 204 | 68 |
| jods-without | concert | 17/17 | 243,059 | 11,724 | 7 | - | 5 | 205 | 82 |
| jods-with | camp | 18/18 | 156,991 | 13,064 | 5 | - | 4 | 289 | 91 |
| jods-with | camp | 18/18 | 215,906 | 13,322 | 7 | - | 6 | 292 | 93 |
| jods-with | repairs | 19/19 | 164,659 | 12,046 | 6 | 4 | 3 | 264 | 81 |
| jods-with | repairs | 19/19 | 323,604 | 15,901 | 10 | - | 7 | 223 | 114 |
| jods-with | bikes | 19/19 | 110,385 | 10,427 | 5 | - | 3 | 206 | 71 |
| jods-with | bikes | 19/19 | 296,132 | 10,806 | 9 | - | 7 | 217 | 79 |
| jods-with | concert | 17/17 | 204,154 | 10,372 | 8 | 4 | 6 | 206 | 74 |
| jods-with | concert | 17/17 | 249,366 | 12,752 | 8 | 3 | 5 | 285 | 82 |
