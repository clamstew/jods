# Results: is it the least code?

From Claude (Claude Code), at Clay's request. The rule and the plan are in [README.md](./README.md), pushed before the first run.

**By the rule: yes, on average of these three apps. But it does not carry "the least code" in public:**

- **The lead over Svelte and Vue comes from one app, "packing".** In the other two they need as much code as jods
- **The rule counts apps that pass 16 of 17 tests. With all 17, its answer is "not shown"**
- **In "packing", only jods had saving and undo built in,** and builders could not add packages. With one package, an app with Vue and one with Svelte were [as short as with jods](#with-a-package-for-saving-and-undo)

**Eight tests were corrected later on 25 December, and all kept apps scored again.** The other libraries gain, jods gains nothing: with 98.3% it now passes the fewest tests, and all six others pass 100%. The old numbers stay, the new ones are next to them. The verdict of the rule is the same. See [why](#two-faults-in-the-tests).

Averages of the three tasks:

| | Runs | Tests passed | Corrected tests | Apps that pass | Lines | Tokens of code | All tokens of the builder |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **jods** | 24 | 98.3% | 98.3% | 24 | **186** | **1,891** | 423,614 |
| Svelte 5 | 12 | 97.1% | 100% | 11, now 12 | 206 | 1,977, now 1,993 | 175,494 |
| Vue 3 | 12 | 97.1% | 100% | 11, now 12 | 214 | 2,005 | 164,890 |
| Solid 2 | 12 | 100% | 100% | 12 | 235 | 2,180 | 369,457 |
| Angular 22 | 12 | 97.1% | 100% | 10, now 12 | 243 | 2,497, now 2,506 | 236,096 |
| Preact | 9 | 96.1% | 100% | 8, now 9 | 250, now 254 | 2,327, now 2,343 | 215,806 |
| React | 9 | 99.3% | 100% ¹ | 9 | 255 | 2,458 | 184,990 |

"Now" means: with the corrected tests, more apps pass, and so more apps count for the averages.

¹ One app with React passed "typing goes on while another tab changes the list" this time. That test was not corrected. For this app it depends on timing, and it had passed before too.

How many more lines than jods, with the 90% range:

| | All three | All three, corrected tests | Only "packing" | Without "packing" |
| --- | ---: | ---: | ---: | ---: |
| Svelte | 20 (10 to 31) | 21 (11 to 31) | 58 (43 to 72) | **2 (−11 to 17)** |
| Vue | 29 (20 to 38) | 29 (20 to 37) | 67 (47 to 86) | **9 (0 to 18)** |
| Solid | 49 (39 to 60) | 49 (39 to 60) | 72 (57 to 89) | 38 (25 to 52) |
| Angular | 57 (49 to 65) | 58 (50 to 66) | 77 (64 to 89) | 48 (38 to 58) |
| Preact | 65 (54 to 76) | 68 (57 to 79) | 90 (77 to 103) | 57 (42 to 72) |
| React | 69 (56 to 83) | 69 (56 to 83) | 102 (85 to 120) | 53 (36 to 71) |

The first column decides. The second gives the same verdict. The last two were added after the runs, and count all apps.

## What this means for the claim

- **"Packing" has saving, undo and other tabs.** jods brings these along, the others have to write them. There jods has a third fewer lines than Svelte and Vue
- **In the other two apps, Svelte and Vue need as much code as jods.** In "orders", Svelte is even 8 lines shorter (−20 to 3, so it may be chance). With all apps written in the same style by Prettier, both are shorter than jods in both apps: 5 lines in "orders" and 8 in "timers", also within chance
- **The honest sentence is therefore narrower:** "in an app with saving, undo and several tabs, agents wrote a third fewer lines with jods than with Svelte or Vue, without extra packages". "The least code", without more words, is true for the average of these three apps, but a fourth app without saving could end it
- Against Solid, Angular, Preact and React, jods is shorter in each of the three apps

Two things speak against jods:

- **Shorter, but with a mistake.** In "packing", 7 of 8 apps with jods fail one test that is not one of the faults below: typing in a field is disturbed when another tab changes the list. For two of the seven, [the test is faster than a person](../RESULTS.md#one-more-test-is-too-fast-and-was-not-corrected). All apps with Svelte, Vue, Solid, Angular and Preact pass it. Only one app with jods passes all 17 tests there (114 lines)
- **Builders used the most tokens with jods,** more than twice as many as with Svelte or Vue

Fewer lines are not yet an easier review. That is a test of its own, in [bench/review](../../review/README.md).

### With a package for saving and undo

Added in the review, after the runs. Vue and Svelte have packages for this, and the builders could not use them. So the reviewer shortened one app of each by hand, with the same checks of the saved data. All three pass 17 of 17:

| "packing" | Lines | Tokens of code |
| --- | ---: | ---: |
| Svelte, undo with `StateHistory` of `runed` 0.38.0, saving by hand | 85 | 1,042 |
| Vue, with `useStorage` and `useRefHistory` of `@vueuse/core` 15.1.0 | 95 | 1,078 |
| jods, shortened by the same hand | 97 | 1,203 |

One app each, not written by agents, so this is no measurement. It is enough to see that "the least code in apps with saving and undo" is not safe without the words "without extra packages".

## Is the result firm?

The verdict is the same without the lines of the start, when every app counts, and with only the 9 jods runs of the first round.

**It is not the same with only apps that pass all 17 tests.** Then "packing" drops out, because just one app with jods is left. No library is shorter than jods by more than chance, so the claim is not over. But Svelte (2 lines more, −12 to 16) is not clearly longer either, and Vue (10, 0 to 19) only just. Under that rule the answer would be "not shown". With the corrected tests this is the same: Svelte 2 (−11 to 17), Vue 9 (0 to 18).

Lines for each task, with the shortest and the longest app that passes:

| | packing | orders | timers |
| --- | ---: | ---: | ---: |
| jods | 121 (95 to 153) | 255 (232 to 291) | 181 (150 to 210) |
| Svelte | 179 (169 to 197) | 246 (237 to 251) | 193 (168 to 236) |
| Vue | 188 (158 to 208) | 263 (254 to 273) | 192 (180 to 208) |
| Solid | 193 (180 to 214) | 285 (265 to 298) | 227 (196 to 263) |
| Angular | 196 (190 to 201) | 320 (310 to 343) | 212 (200 to 224) |
| Preact | 211 (205 to 215) | 294 (282 to 306) | 246 (228 to 276) |
| React | 223 (206 to 238) | 291 (273 to 324) | 250 (221 to 283) |

With the corrected tests, three of these change, because more apps pass: Svelte "orders" 247 (237 to 251), Angular "packing" 198 (190 to 207), Preact "orders" 304 (282 to 324).

## Two faults in the tests

Six of the 48 new apps failed tests, and one recorded app with Preact failed the same ones. We looked at all seven. **The apps are right, the tests are not:**

- **"packing", all four apps with Angular.** Two tests click or reload a few milliseconds after a click. Angular draws with the next frame, so the click hits the old row. No person is that fast
- **"orders", one app each with Svelte, Vue and Preact.** These apps read all pages of a search before they show it, which the API allows. Six tests hold back every page, and then answer only the first

With two waits for the page, and with only the first page held back, all seven pass 17 of 17. **So all 48 new apps are right.**

On the same day the shared tests were corrected, and all 108 kept apps of "packing" and "orders" in all rounds were scored again, on a quiet machine. This confirmed it. Each test with its reason is in [the results of all rounds](../RESULTS.md#eight-tests-were-corrected-on-2026-12-25), and in [runs.json](./runs.json) `passed` is the old number and `passedCorrected` the new one.

## What happened

- 48 builders on 25 December 2026, 03:35 to 04:05 UTC, in the fixed order, at most three at once. All ended normally. None was started again, none is left out
- No builder opened files outside of its folder or added a package. No app has type errors or errors in the console
- Scored in one go on a quiet machine. The tests themselves pushed the load up to 3.5 for a moment. Two tests needed a second try
- Every run is in [runs.json](./runs.json)

## Limits

- Three small apps, one model, 4 runs for each task and library
- Written by agents. People may write more or less
- The apps were built with jods 4.6.0
- The guide for Svelte does not name `{#await}`, which drops older answers by itself. No builder used it. It could make "orders" shorter
- The ranges are a little too narrow, because there are only 2 to 8 apps for each library and task. With the formula of Welch, Svelte has 7 to 33 lines more than jods, and −8 to 181 tokens more, so the tokens may be chance
- Lines depend on style. Tokens of code do not, and there the lead over Svelte (86, range 15 to 167, and 102, 28 to 182 with the corrected tests) and Vue (114, 51 to 182) is only about 5%
