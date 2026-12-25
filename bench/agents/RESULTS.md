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

**Added later that day: the late save is a fault of jods too.** Someone can type without a pause while the other tab gets a change, for example from a server. In two real Chrome tabs with 4.7.1, with 5 to 20 letters a second, 862 of 8,033 letters were lost ([#501](https://github.com/clamstew/jods/pull/501)).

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

## Round 2: jods 4.8.0 against everything new together, 2026-12-25

Does the next jods need fewer tokens than 4.8.0 ([#486](https://github.com/clamstew/jods/issues/486))? 160 builders with the same small model as in round 1: jods 4.8.0 from npm (`jods-before`) and 4.9.0 with one page for agents and errors that are easier to read (`jods-after`), 4 new tasks, 20 runs each. The rules and the lines were written before the first run and are in [README.md](./README.md#round-2-jods-480-against-everything-new-together).

**`summary.mjs --round 2` says: THE NEW VERSION DOES NOT HELP with new apps.**

- All tokens: 1.9% fewer (90% range -6.5 to 9.9). At least 10% was asked for. The middle runs need 2.8% more (from 11.6% more to 9.2% fewer)
- Tests: 2.2 points higher (-0.3 to 4.9). At least 3 was asked for
- By the price that `claude` reports, a run costs 0.7% more (from 5.4% more to 3.7% less)

How far to trust it:

- **It is close to "not shown".** The line asks for a whole range below 10%, and it ends at 9.9. The ranges are drawn at random. Drawn again 200 times, the end was at 10 or more 3 times
- In the simulation from before, this verdict comes in 63% of the rounds when the new version saves nothing, in 28% when it really saves 5%, and in 6% when it really saves 10%. So a small saving is still possible, a large one is not likely
- **One check in "prices" was unfair, see below.** With the corrected test, the verdict is the same
- **What it does not show:** other models, larger apps, changes to an app that is there already, and people. It says nothing about how good the changes are for a person who reads the page or an error. And nobody can say from it what a single one of the changes does

Tests passed in %, with the lowest and highest run:

| | expenses | pocket | prices | sketch | all |
| --- | ---: | ---: | ---: | ---: | ---: |
| `jods-before` | 100.0 (100 to 100) | 99.2 (94 to 100) | 82.8 (0 to 100) | 99.7 (94 to 100) | 95.4 |
| `jods-after` | 100.0 (100 to 100) | 99.4 (94 to 100) | 91.3 (75 to 100) | 99.7 (94 to 100) | 97.6 |

Average of a run:

| | Output tokens | All tokens | Rounds | Files opened | Missed repaints | Lines | Tokens of code | JS, gzip | Type errors | Console errors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `jods-before` | 36,299 | 492,538 | 13.3 | 7.1 | 0.42 | 285 | 3,149 | 9,083 B | 0.00 | 0.00 |
| `jods-after` | 36,565 | 483,127 | 12.2 | 5.5 | 0.28 | 275 | 3,185 | 8,608 B | 0.00 | 0.00 |

Tokens saved in each task, in %. The verdict is about all of them together:

| Task | All tokens, before / after | Saved | Middle run | Tests, points | All other tasks without it |
| --- | ---: | ---: | ---: | ---: | ---: |
| expenses | 564,485 / 560,414 | 1 (-18 to 17) | -15 (-30 to 11) | 0.0 | 2 (-7 to 11) |
| pocket | 493,699 / 505,373 | -2 (-18 to 11) | -7 (-19 to 12) | 0.3 | 3 (-7 to 13) |
| prices | 439,343 / 416,183 | 5 (-14 to 20) | 15 (-19 to 31) | 8.4 | 1 (-9 to 10) |
| sketch | 472,623 / 450,538 | 5 (-13 to 19) | -2 (-20 to 18) | 0.0 | 1 (-9 to 10) |

**Without "pocket",** which slightly favours the new page by the review from before: 3.3% fewer tokens (-7 to 13), tests 2.8 points higher (-0.4 to 6.5). The task that should have helped the new page did not: it is the only one where the new version needs more tokens on average.

**Too easy or too hard:**

- **"expenses" was too easy for its tests:** every builder passed all. It still counts, as the plan says
- "pocket" and "sketch" are nearly as easy: 35 and 38 of 40 passed all. So only "prices" could show a difference in the tests
- No task was too hard. In "prices" 16 of 40 passed all, 20 of 40 with the corrected test

### One check in "prices" was unfair

Seven checks counted rows by their whole text, also by text that the app hides. Some apps keep `was $3.20` in every row and show it only when the price is changed. The owner sees a page that is right, but three tests failed. 11 of 40 apps lose tests by that, 5 with the old and 6 with the new version.

After the verdict, the test was corrected and all 40 apps of "prices" were scored again, as the [README](./README.md) asks for. The reference apps pass, and all 6 planted mistakes are still noticed. `tests/prices.spec.js` is the corrected one now. The one from before is in fcdbaf03d.

| | Before | Corrected |
| --- | ---: | ---: |
| "prices", `jods-before` / `jods-after` | 82.8 / 91.3% | 86.9 / 96.3% |
| All tasks, `jods-before` / `jods-after` | 95.4 / 97.6% | 96.4 / 98.8% |
| Points higher | 2.2 (-0.3 to 4.9) | 2.4 (0.2 to 5.0) |
| Points higher without "pocket" | 2.8 (-0.4 to 6.5) | 3.1 (0.2 to 6.6) |

**The verdict is the same:** 2.4 is below 3. No app fails a test that it passed before.

The last row is above 3, and with it alone the second line would say "helps". It has no vote, and it was counted afterwards. **It also depends on one app:** `vaNmJx`, with 4.8.0, fails all 16 tests because its list has no name, which the task asks for. A mistake like that has little to do with jods. Without that app, the difference in all four tasks is 1.1 points, and 1.3 with the corrected test.

### Failed tests

With 4.8.0 59 tests failed in 14 apps, with the new version 31 in 17 apps. With the corrected test it is 46 in 12 apps and 15 in 15 apps. These are left:

| Task | What fails | Before | After |
| --- | --- | ---: | ---: |
| prices | The last part cannot be reached. In one of these apps, the list also does not start at the top after another search | 5 apps | 5 apps |
| prices | "Only changed" with a search: after "Reset" the part is still there, or the number is wrong | 3 apps | 6 apps |
| prices | The list has no name (`vaNmJx`), all 16 tests | 1 app | - |
| prices | Two apps with several mistakes: a new price is not taken over, or `was 2.00` without the `$` | 2 apps | - |
| prices | The list does not stay where it is when a price changes | 3 apps | 1 app |
| pocket | "Save" with an empty form does not say what is missing | 3 apps | 2 apps |
| sketch | A click with the pen leaves no dot | 1 app | 1 app |

Some apps are in more than one row.

**Why the last part cannot be reached:** all ten apps draw only the rows near the screen and put padding on the list for the others. The padding counts into the height of the list, so the list itself is about 190,000 to 270,000 pixels high instead of a part of the window, and scrolling gets stuck. All ten were scrolled again with pauses, as a person does, and none reached the end. So that test is fair. The mistake is in the layout, not in jods, and both versions have it equally often.

### What builders looked up

Counted by words in their commands, so the numbers are not exact.

| Of 80 builders each | Before | After |
| --- | ---: | ---: |
| Opened the page for agents (`AGENTS.d.ts`, now `USAGE.md`) | 79 | 78 |
| Then a second page (`USAGE.md`) | 52 | - |
| Looked into the compiled JavaScript | 20 | **36** |
| Use `jods/element` | 17 | 3 |
| Use `jods/batch` | 18 | 4 |
| Use `jods/html` | 33 | 37 |

They open fewer files (5.5 instead of 7.1) and need about one round less. That does not make the average run clearly cheaper.

**More of them look into the compiled JavaScript.** By their own descriptions, they want to know how `jods/html` treats `key`, `style` and other attributes, when `subscribe()` calls, how `onUpdate()` and deleting in a store work, and what the history drops. The page could answer that.

### How it was done

- No builder failed, none was repeated, none reached the 40 minutes. They ran from 13:54 to 16:17 UTC, three at a time, on a machine that did nothing else (4 cores, 16 GB, Node 22.24)
- **Scoring stopped once, after 41 of 160 apps, at 16:35 UTC.** One app fails many tests, which print the text of 4,800 parts. That was 1.1 MB, more than Node allows by default, so our script ended its tests. One line in `check.mjs` was changed at 16:40, and scoring went on until 17:37. No test, no task and none of the 41 scores changed. Leaving such apps out would have made the numbers look better
- **41 rows of the results were seen before the last app was scored,** because `lookups.mjs` printed them also when scoring was not complete. It does not anymore. It was at 16:36, so before the line above was changed. All builders had ended by then, and the line changes only how much the tests may print
- `run-round.mjs` wrote "no result" for all 160 builders. That is wrong: each has a complete result with success. The script looks for a line that starts in a certain way, and the current `claude` writes its fields in another order. That is fixed too. Tokens and tests do not use it
- `summary.mjs` names six runs with `../`. All were in `node_modules/jods` of their own folder
- 27 builders left an empty lock folder of Vite in `node_modules/jods`, so those folders were kept as they were
- Every `package.json` says jods 4.8.0, also for `jods-after`. Those 80 builders had 4.9.0, file for file the packed one
- There was no round with a larger model
- The apps are on the branch `claude/lab-round-2-apps`, to score them again. The logs name the model, so they are not in the repository

### Every run of round 2

"Run" is the name of its folder there. "Guide" is the round in which the page for agents was opened. "Files opened" are those of the jods package. The number in brackets is the one with the corrected test, if it is another one.

| Version | Task | Run | Tests passed | All tokens | Output tokens | Rounds | Guide | Files opened | Lines | Seconds |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jods-before | expenses | MHxOP1 | 16/16 | 341,105 | 37,414 | 10 | 4 | 7 | 312 | 161 |
| jods-before | expenses | Oobos9 | 16/16 | 346,379 | 44,977 | 11 | 4 | 7 | 459 | 183 |
| jods-before | expenses | xChew5 | 16/16 | 358,978 | 48,367 | 10 | 4 | 6 | 264 | 200 |
| jods-before | expenses | GXNt6v | 16/16 | 370,729 | 38,995 | 10 | 5 | 5 | 408 | 166 |
| jods-before | expenses | ahjYZT | 16/16 | 380,357 | 42,538 | 10 | 6 | 5 | 268 | 179 |
| jods-before | expenses | 5b6MM8 | 16/16 | 399,780 | 41,467 | 11 | 3 | 7 | 277 | 175 |
| jods-before | expenses | QaR8dc | 16/16 | 465,433 | 50,202 | 11 | 3 | 6 | 328 | 207 |
| jods-before | expenses | 1iDNnx | 16/16 | 480,656 | 42,024 | 12 | 4 | 5 | 286 | 178 |
| jods-before | expenses | lgiPHD | 16/16 | 483,962 | 46,337 | 12 | 4 | 6 | 429 | 189 |
| jods-before | expenses | wDFbIu | 16/16 | 484,259 | 46,987 | 11 | 4 | 5 | 306 | 194 |
| jods-before | expenses | dBvrlf | 16/16 | 537,342 | 47,441 | 12 | 4 | 5 | 326 | 199 |
| jods-before | expenses | 4xjnVv | 16/16 | 566,071 | 54,830 | 12 | 4 | 6 | 365 | 229 |
| jods-before | expenses | Aj0bet | 16/16 | 567,634 | 42,607 | 14 | 4 | 8 | 324 | 181 |
| jods-before | expenses | uDsro8 | 16/16 | 591,919 | 40,407 | 13 | 4 | 7 | 393 | 170 |
| jods-before | expenses | TajOY9 | 16/16 | 620,841 | 50,927 | 12 | 4 | 6 | 476 | 215 |
| jods-before | expenses | u5AHMc | 16/16 | 642,758 | 49,686 | 15 | 4 | 7 | 358 | 215 |
| jods-before | expenses | 2rq5Cr | 16/16 | 875,955 | 63,715 | 16 | 4 | 6 | 372 | 273 |
| jods-before | expenses | ndlOrb | 16/16 | 891,411 | 49,507 | 19 | 4 | 7 | 382 | 208 |
| jods-before | expenses | dG62Jx | 16/16 | 927,289 | 52,090 | 20 | 4 | 9 | 345 | 231 |
| jods-before | expenses | 6ofje1 | 16/16 | 956,838 | 56,445 | 16 | 4 | 6 | 480 | 230 |
| jods-before | pocket | CZTRll | 18/18 | 226,993 | 31,465 | 8 | 3 | 3 | 296 | 135 |
| jods-before | pocket | mT3pTI | 18/18 | 305,120 | 30,304 | 10 | 3 | 5 | 371 | 135 |
| jods-before | pocket | scV6K5 | 18/18 | 351,014 | 25,243 | 11 | 3 | 7 | 297 | 109 |
| jods-before | pocket | jCd3nM | 18/18 | 381,800 | 30,317 | 12 | 3 | 5 | 354 | 131 |
| jods-before | pocket | VOvKRJ | 18/18 | 397,602 | 39,886 | 14 | 3 | 5 | 398 | 164 |
| jods-before | pocket | 7P05LS | 18/18 | 424,501 | 30,156 | 12 | - | 7 | 395 | 134 |
| jods-before | pocket | Esgcq1 | 17/18 | 424,638 | 32,029 | 13 | 4 | 12 | 301 | 137 |
| jods-before | pocket | Xk1WtE | 18/18 | 458,733 | 35,055 | 13 | 3 | 7 | 322 | 152 |
| jods-before | pocket | rMr43p | 18/18 | 467,615 | 36,701 | 13 | 3 | 6 | 416 | 156 |
| jods-before | pocket | QbxYfE | 18/18 | 468,063 | 40,680 | 12 | 3 | 6 | 300 | 173 |
| jods-before | pocket | oqrOUO | 17/18 | 477,819 | 34,890 | 13 | 3 | 13 | 276 | 149 |
| jods-before | pocket | JnyvJQ | 18/18 | 491,053 | 39,568 | 13 | 3 | 5 | 390 | 163 |
| jods-before | pocket | qs0syn | 18/18 | 524,407 | 37,528 | 14 | 3 | 8 | 321 | 168 |
| jods-before | pocket | VWog04 | 18/18 | 558,697 | 33,312 | 14 | 3 | 6 | 364 | 152 |
| jods-before | pocket | DSknwd | 18/18 | 571,827 | 42,307 | 14 | 4 | 10 | 404 | 177 |
| jods-before | pocket | JxPC2i | 17/18 | 576,771 | 42,326 | 18 | 5 | 9 | 281 | 182 |
| jods-before | pocket | uFEijJ | 18/18 | 606,522 | 43,393 | 15 | 4 | 14 | 339 | 182 |
| jods-before | pocket | 6Uvpiu | 18/18 | 691,769 | 38,077 | 21 | 3 | 9 | 316 | 163 |
| jods-before | pocket | hXsoqt | 18/18 | 720,684 | 53,782 | 15 | 5 | 12 | 457 | 225 |
| jods-before | pocket | PI5qnE | 18/18 | 748,361 | 42,734 | 17 | 4 | 9 | 313 | 183 |
| jods-before | prices | 3h7t1M | 16/16 | 139,019 | 21,392 | 6 | 3 | 3 | 143 | 96 |
| jods-before | prices | 5mS0ER | 11/16 (14) | 206,696 | 30,744 | 7 | 3 | 2 | 225 | 132 |
| jods-before | prices | eUAyoD | 16/16 | 246,733 | 27,298 | 9 | 3 | 4 | 211 | 124 |
| jods-before | prices | kPN4hd | 13/16 (16) | 256,839 | 26,076 | 9 | 3 | 5 | 180 | 110 |
| jods-before | prices | QZNYMp | 16/16 | 290,608 | 24,925 | 11 | 3 | 7 | 142 | 111 |
| jods-before | prices | pzkgOy | 16/16 | 297,568 | 23,469 | 11 | 4 | 4 | 143 | 103 |
| jods-before | prices | V9GEHI | 7/16 (8) | 324,790 | 22,567 | 12 | 3 | 7 | 191 | 101 |
| jods-before | prices | xZXAhO | 6/16 | 372,979 | 28,080 | 12 | 5 | 9 | 168 | 126 |
| jods-before | prices | vaNmJx | 0/16 | 435,534 | 26,360 | 14 | 3 | 6 | 164 | 117 |
| jods-before | prices | HyDBah | 16/16 | 439,177 | 30,863 | 14 | 3 | 10 | 181 | 137 |
| jods-before | prices | EPDrrs | 10/16 (13) | 463,996 | 36,095 | 14 | 3 | 7 | 231 | 157 |
| jods-before | prices | gDYgXI | 13/16 (16) | 496,095 | 26,392 | 13 | 5 | 10 | 157 | 114 |
| jods-before | prices | kyj3kk | 16/16 | 517,812 | 29,662 | 15 | 3 | 6 | 156 | 133 |
| jods-before | prices | izuPrv | 16/16 | 530,727 | 35,546 | 14 | 3 | 11 | 218 | 157 |
| jods-before | prices | mIAyfl | 16/16 | 597,582 | 30,405 | 17 | 3 | 9 | 140 | 138 |
| jods-before | prices | zCiUfF | 15/16 | 604,275 | 36,404 | 17 | 3 | 7 | 233 | 173 |
| jods-before | prices | KGD5RO | 16/16 | 612,172 | 34,389 | 17 | 4 | 7 | 172 | 153 |
| jods-before | prices | i0JJKi | 15/16 | 617,226 | 39,745 | 14 | 3 | 8 | 152 | 181 |
| jods-before | prices | mXPujC | 16/16 | 628,274 | 35,542 | 17 | 3 | 9 | 266 | 157 |
| jods-before | prices | XZfsSP | 15/16 | 708,767 | 44,474 | 15 | 3 | 9 | 165 | 204 |
| jods-before | sketch | elKjSZ | 16/16 | 268,898 | 25,397 | 10 | 3 | 8 | 323 | 108 |
| jods-before | sketch | gNjX9p | 16/16 | 319,909 | 27,906 | 11 | 3 | 4 | 249 | 119 |
| jods-before | sketch | Ykpa39 | 15/16 | 337,348 | 27,928 | 12 | 3 | 7 | 245 | 125 |
| jods-before | sketch | hyxx2E | 16/16 | 363,462 | 35,368 | 11 | 4 | 11 | 297 | 152 |
| jods-before | sketch | E4c5fP | 16/16 | 372,271 | 26,606 | 12 | 3 | 4 | 211 | 118 |
| jods-before | sketch | jiEIgo | 16/16 | 374,315 | 34,158 | 12 | 3 | 10 | 243 | 143 |
| jods-before | sketch | BJKYjA | 16/16 | 390,033 | 24,285 | 13 | 3 | 5 | 229 | 110 |
| jods-before | sketch | Nq1YsG | 16/16 | 390,575 | 27,565 | 13 | 3 | 7 | 273 | 118 |
| jods-before | sketch | W1jPHT | 16/16 | 397,652 | 23,440 | 13 | 4 | 9 | 244 | 102 |
| jods-before | sketch | cHL8An | 16/16 | 411,155 | 29,507 | 13 | 3 | 6 | 236 | 128 |
| jods-before | sketch | Henjhk | 16/16 | 422,229 | 30,101 | 13 | 3 | 6 | 261 | 129 |
| jods-before | sketch | cn24mU | 16/16 | 435,312 | 30,791 | 13 | 3 | 5 | 290 | 131 |
| jods-before | sketch | qYMhzv | 16/16 | 480,249 | 31,408 | 14 | 3 | 9 | 249 | 135 |
| jods-before | sketch | 99GDo3 | 16/16 | 486,994 | 29,095 | 15 | 3 | 10 | 230 | 129 |
| jods-before | sketch | hVnGDA | 16/16 | 543,306 | 31,501 | 17 | 4 | 9 | 230 | 136 |
| jods-before | sketch | zUQbCc | 16/16 | 584,152 | 32,030 | 17 | 5 | 6 | 233 | 137 |
| jods-before | sketch | 4XtQtf | 16/16 | 611,718 | 29,738 | 16 | 4 | 6 | 269 | 129 |
| jods-before | sketch | lJvQIP | 16/16 | 698,756 | 35,618 | 17 | 3 | 8 | 239 | 154 |
| jods-before | sketch | IobmYy | 16/16 | 750,719 | 39,249 | 20 | 4 | 12 | 279 | 169 |
| jods-before | sketch | p91ohk | 16/16 | 813,398 | 35,047 | 19 | 3 | 5 | 277 | 152 |
| jods-after | expenses | IyIb2p | 16/16 | 203,712 | 33,300 | 7 | 3 | 5 | 288 | 146 |
| jods-after | expenses | rjtGop | 16/16 | 238,310 | 32,945 | 8 | 4 | 5 | 367 | 140 |
| jods-after | expenses | Gbjvss | 16/16 | 308,382 | 36,690 | 9 | - | 3 | 326 | 155 |
| jods-after | expenses | EEC1aC | 16/16 | 398,891 | 34,511 | 11 | 5 | 4 | 315 | 147 |
| jods-after | expenses | UGphwX | 16/16 | 459,551 | 32,311 | 12 | 3 | 6 | 314 | 143 |
| jods-after | expenses | ToGSAk | 16/16 | 477,153 | 52,557 | 11 | - | 5 | 328 | 215 |
| jods-after | expenses | J4ppo3 | 16/16 | 480,283 | 41,872 | 11 | 3 | 5 | 376 | 170 |
| jods-after | expenses | IQHDEw | 16/16 | 513,086 | 44,111 | 12 | 4 | 5 | 343 | 182 |
| jods-after | expenses | 8efRzv | 16/16 | 517,993 | 52,377 | 11 | 5 | 3 | 412 | 216 |
| jods-after | expenses | sBDYn7 | 16/16 | 564,443 | 49,135 | 12 | 4 | 4 | 506 | 199 |
| jods-after | expenses | MTu383 | 16/16 | 608,892 | 38,801 | 13 | 4 | 6 | 372 | 162 |
| jods-after | expenses | 07wEvo | 16/16 | 609,948 | 63,613 | 11 | 4 | 3 | 471 | 262 |
| jods-after | expenses | F3UeUk | 16/16 | 611,665 | 39,680 | 14 | 4 | 8 | 317 | 175 |
| jods-after | expenses | rLU25c | 16/16 | 627,306 | 40,749 | 14 | 4 | 6 | 342 | 180 |
| jods-after | expenses | ZI8tIW | 16/16 | 628,304 | 53,270 | 13 | 4 | 5 | 276 | 223 |
| jods-after | expenses | 4JA1pU | 16/16 | 679,783 | 47,018 | 16 | 4 | 7 | 279 | 198 |
| jods-after | expenses | Unu4Wi | 16/16 | 707,744 | 44,314 | 14 | 3 | 6 | 264 | 190 |
| jods-after | expenses | CUFikF | 16/16 | 808,832 | 46,294 | 17 | 4 | 5 | 305 | 198 |
| jods-after | expenses | oF89ZE | 16/16 | 854,803 | 54,039 | 16 | 4 | 9 | 339 | 235 |
| jods-after | expenses | 5eqcTV | 16/16 | 909,206 | 60,067 | 15 | 4 | 5 | 394 | 245 |
| jods-after | pocket | P5W0PF | 18/18 | 273,424 | 33,887 | 8 | 3 | 9 | 330 | 142 |
| jods-after | pocket | GG6rEs | 18/18 | 329,439 | 38,594 | 10 | 6 | 4 | 329 | 160 |
| jods-after | pocket | os4guo | 18/18 | 364,432 | 32,341 | 11 | 5 | 5 | 271 | 139 |
| jods-after | pocket | ZttiEd | 18/18 | 369,639 | 33,062 | 11 | 3 | 6 | 319 | 140 |
| jods-after | pocket | EuZfkD | 17/18 | 409,263 | 31,139 | 12 | 4 | 6 | 287 | 135 |
| jods-after | pocket | mW8rTf | 18/18 | 414,781 | 29,787 | 12 | 5 | 7 | 308 | 125 |
| jods-after | pocket | ByP0cX | 18/18 | 419,150 | 40,795 | 11 | 5 | 8 | 314 | 174 |
| jods-after | pocket | 7ktWLk | 18/18 | 476,473 | 45,149 | 11 | 5 | 10 | 268 | 190 |
| jods-after | pocket | yvdEw8 | 18/18 | 486,098 | 44,758 | 11 | 4 | 8 | 336 | 186 |
| jods-after | pocket | IrZhNq | 18/18 | 506,548 | 32,900 | 13 | 3 | 9 | 247 | 146 |
| jods-after | pocket | eAyand | 18/18 | 507,213 | 45,152 | 12 | 3 | 8 | 335 | 190 |
| jods-after | pocket | egqsrv | 18/18 | 530,218 | 37,448 | 13 | 5 | 5 | 401 | 153 |
| jods-after | pocket | vxbeKK | 18/18 | 541,776 | 36,467 | 14 | 4 | 8 | 308 | 159 |
| jods-after | pocket | FrlGwW | 18/18 | 545,734 | 36,655 | 13 | 3 | 5 | 295 | 157 |
| jods-after | pocket | dp55vG | 18/18 | 547,139 | 41,013 | 13 | 3 | 8 | 288 | 181 |
| jods-after | pocket | r4qjeu | 18/18 | 553,415 | 43,988 | 12 | 3 | 7 | 267 | 184 |
| jods-after | pocket | qK5Ecj | 17/18 | 643,232 | 38,046 | 15 | 4 | 8 | 256 | 161 |
| jods-after | pocket | FVMAir | 18/18 | 661,087 | 51,862 | 13 | 3 | 8 | 310 | 218 |
| jods-after | pocket | wmV3kq | 18/18 | 759,336 | 42,593 | 16 | 3 | 7 | 263 | 186 |
| jods-after | pocket | OT91xh | 18/18 | 769,062 | 45,856 | 16 | 5 | 8 | 347 | 210 |
| jods-after | prices | 1PEYmF | 15/16 (16) | 257,765 | 21,820 | 9 | 3 | 4 | 176 | 97 |
| jods-after | prices | i5J9o5 | 15/16 | 259,301 | 25,734 | 9 | 3 | 4 | 228 | 118 |
| jods-after | prices | 9LFtR0 | 13/16 (16) | 284,504 | 23,537 | 10 | 3 | 3 | 183 | 103 |
| jods-after | prices | BL1sZT | 16/16 | 304,790 | 24,429 | 10 | 3 | 7 | 173 | 108 |
| jods-after | prices | yMYaSO | 12/16 (15) | 314,248 | 26,594 | 10 | 3 | 4 | 168 | 119 |
| jods-after | prices | QopFMY | 15/16 | 316,931 | 34,295 | 9 | 3 | 3 | 201 | 152 |
| jods-after | prices | qfWAeE | 15/16 | 345,489 | 24,804 | 11 | 4 | 3 | 226 | 108 |
| jods-after | prices | 0MvVSO | 15/16 | 363,066 | 38,747 | 10 | 3 | 5 | 155 | 173 |
| jods-after | prices | atvXPC | 15/16 | 365,618 | 25,995 | 11 | 4 | 4 | 249 | 116 |
| jods-after | prices | Er3jTu | 12/16 (15) | 365,958 | 30,734 | 10 | 4 | 4 | 166 | 133 |
| jods-after | prices | WcGOTO | 12/16 (15) | 404,269 | 47,155 | 10 | 3 | 5 | 220 | 204 |
| jods-after | prices | ez62Io | 16/16 | 422,623 | 29,150 | 13 | 3 | 7 | 188 | 131 |
| jods-after | prices | 3chVTd | 15/16 | 428,232 | 32,660 | 11 | 3 | 3 | 230 | 140 |
| jods-after | prices | tTRQnV | 15/16 | 429,993 | 34,314 | 12 | 3 | 4 | 194 | 152 |
| jods-after | prices | bvJ5Qp | 15/16 | 434,295 | 32,244 | 12 | 3 | 5 | 213 | 154 |
| jods-after | prices | cAWE2d | 12/16 (15) | 475,278 | 33,939 | 12 | 4 | 6 | 221 | 153 |
| jods-after | prices | 943HNH | 16/16 | 579,058 | 45,301 | 13 | 3 | 7 | 166 | 200 |
| jods-after | prices | 6F7waO | 16/16 | 630,392 | 35,013 | 15 | 3 | 5 | 218 | 157 |
| jods-after | prices | 3mRNGy | 16/16 | 632,637 | 28,874 | 16 | 4 | 6 | 186 | 128 |
| jods-after | prices | oszV0a | 16/16 | 709,203 | 47,552 | 14 | 3 | 6 | 185 | 210 |
| jods-after | sketch | kfn2id | 16/16 | 214,131 | 25,428 | 8 | 3 | 3 | 226 | 112 |
| jods-after | sketch | yGdBI8 | 16/16 | 241,912 | 26,432 | 8 | 3 | 3 | 240 | 111 |
| jods-after | sketch | SuXNXu | 16/16 | 319,287 | 23,389 | 11 | 4 | 4 | 261 | 101 |
| jods-after | sketch | paF1ml | 16/16 | 329,055 | 29,348 | 11 | 6 | 5 | 244 | 132 |
| jods-after | sketch | Tb5umA | 15/16 | 329,115 | 29,906 | 10 | 3 | 5 | 256 | 131 |
| jods-after | sketch | UKB31x | 16/16 | 333,221 | 29,720 | 10 | 3 | 4 | 265 | 126 |
| jods-after | sketch | QB9W9w | 16/16 | 382,815 | 30,403 | 11 | 3 | 8 | 255 | 131 |
| jods-after | sketch | neUsau | 16/16 | 388,817 | 33,758 | 11 | 3 | 3 | 274 | 140 |
| jods-after | sketch | rYvOQ8 | 16/16 | 400,491 | 28,118 | 12 | 3 | 5 | 245 | 122 |
| jods-after | sketch | VoQjNp | 16/16 | 421,226 | 31,945 | 12 | 4 | 6 | 214 | 136 |
| jods-after | sketch | Km1ykr | 16/16 | 430,347 | 29,548 | 12 | 5 | 4 | 219 | 123 |
| jods-after | sketch | qUOGXz | 16/16 | 454,592 | 28,109 | 12 | 3 | 5 | 266 | 122 |
| jods-after | sketch | L52Bdc | 16/16 | 458,579 | 30,694 | 14 | 3 | 5 | 264 | 135 |
| jods-after | sketch | vwgqHd | 16/16 | 492,640 | 37,028 | 13 | 4 | 4 | 226 | 158 |
| jods-after | sketch | le2R98 | 16/16 | 528,448 | 26,301 | 15 | 3 | 6 | 280 | 120 |
| jods-after | sketch | yWfeMC | 16/16 | 536,376 | 36,397 | 14 | 4 | 4 | 243 | 156 |
| jods-after | sketch | 23PkTz | 16/16 | 569,542 | 28,958 | 15 | 5 | 7 | 281 | 127 |
| jods-after | sketch | 2dng52 | 16/16 | 615,909 | 28,510 | 17 | 3 | 6 | 271 | 125 |
| jods-after | sketch | ZgRGZV | 16/16 | 685,107 | 35,597 | 17 | 3 | 6 | 259 | 151 |
| jods-after | sketch | cVRDSI | 16/16 | 879,155 | 33,547 | 20 | 4 | 6 | 261 | 159 |
