# Results

## Small round, 2026-12-24

36 builders with a smaller, cheaper model: 4 versions, 3 tasks, 3 runs, no changes. The rules are in [README.md](./README.md#start-with-a-small-round). jods 4.6.0.

| | Tests passed | Output tokens | All tokens | Lines | Tokens of code |
| --- | ---: | ---: | ---: | ---: | ---: |
| jods | 98.0% | 25,763 | 379,850 | 195 | 2,034 |
| Preact | 96.1% | 22,139 | 215,806 | 262 | 2,489 |
| lit-html on plain objects | 98.0% | 21,398 | 175,571 | 256 | 2,492 |
| React | 99.3% | 23,094 | 184,990 | 264 | 2,600 |

**`summary.mjs --first` says: stop, and drop "best for agents".** jods is 0.0 points ahead of plain objects (90% range -2.0 to 2.0) and needs 20% more output tokens (11 to 31% more).

Plain objects passed 98% here, although the model is a small one. So nobody could be 10 points ahead, and only fewer tokens could have saved the claim. The round shows that these tasks do not need the help of jods. It does not show that apps with jods have more bugs: the differences in tests are one to six failed tests of 153 for each version.

All apps build, with no type or console errors. The apps with jods have the fewest lines, about a quarter fewer, and 18 to 22% fewer tokens of code. Counted is the same for all: every `.ts` and `.tsx` file in `src/`, with comments, without CSS and packages. Without comments it is 15 to 23% fewer tokens. Most of it comes from "packing" (42 to 46% fewer lines, with undo and two tabs built in). In "orders", which uses nothing built in, it is 8 to 12%. That was not what this round decides, and the pass line for "smaller code bases" needs the runs with a change.

### What went wrong

- **jods, "packing", 3 of 3:** "typing goes on while another tab changes the list" fails, each time for another reason, as far as the code and the error show. One app kept a batch open while a name was typed, so changes from the other tab waited too. One kept the typed name only in the field until it was left, and the next draw put the old name back. In the third, `persist()` saves a moment after typing, and the other tab probably wrote its older list over it before that. That third one passes when the test waits half a second after typing (tried on a copy)
- **lit-html, "orders", 1 of 3:** a missing `update()` after typing the email, so "Send order" stayed disabled
- **Preact, "orders", 1 of 3:** six tests around search
- **React, "packing", 1 of 3:** the same test as jods. It passed before the test was changed and when the app was tested again, so it depends on timing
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
| preact | orders | 11/17 | 30,429 | 539,583 | 339 | 128 |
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
| react | packing | 16/17 | 30,213 | 248,598 | 248 | 126 |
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
