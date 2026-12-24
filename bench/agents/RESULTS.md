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
