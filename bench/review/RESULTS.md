# Results, 2026-12-25

From Claude (Claude Code), at Clay's request. The hypothesis and the rules are in [README.md](./README.md), written before the first review.

60 reviews by one smaller model, 20 for each version. jods 4.6.0.

| | jods | Preact | React |
| --- | ---: | ---: | ---: |
| **Planted bugs found**, of 48 | 47 (98%) | 46 (96%) | 42 (88%) |
| **False alarms** for each review | 0.15 | 0.05 | 0.15 |
| **Input tokens** for each review | 25,533 | 30,099 | 27,174 |
| Output tokens | 4,875 | 5,003 | 5,236 |
| Price, in cents | 0.40 | 0.43 | 0.43 |
| Seconds | 23 | 24 | 25 |
| Lines of code read | 266 | 314 | 323 |
| Lines in the app | 234 | 283 | 291 |
| Tokens of code in the app | 2,384 | 2,701 | 2,799 |
| Other real bugs, for each review | 0.35 | 0.25 | 0.20 |

## The verdict: all lines passed, but it may be chance

| Line | Against Preact | Against React |
| --- | --- | --- |
| 1. At most 5 points fewer bugs found | passed: 2.1 points more (90% range -4.2 to 10.4) | passed: 10.4 points more (0.0 to 20.8) |
| 2. At most half a false alarm more | passed: 0.1 more (-0.1 to 0.3) | passed: the same (-0.2 to 0.2) |
| 3. 10 points more bugs **or** 10% fewer input tokens | passed by tokens: 15.2% fewer (7.8 to 21.9) | passed by bugs only: 10.4 points. Tokens: 6.0% fewer (2.3 to 11.8), not enough |

Against React the test hangs on **one bug**. With 46 found instead of 47, jods would be 8.3 points ahead, line 3 would be missed, and the hypothesis would be wrong. The range of these points begins at 0. The plan calls that "may be chance", not "yes".

**Note of 2026-12-25: with today's tests, one of the 12 apps would have been another one.** The apps were picked by the hidden tests of bench/agents: the first two of each kind that pass all of them. Later that day, six tests of "orders" [were corrected](../agents/RESULTS.md#eight-tests-were-corrected-on-2026-12-25), because they failed apps that were right. One of these apps, with Preact and 339 lines, started first and would have been picked instead of `preact-orders-2` with 289. What its reviews would have shown is not known. The numbers on this page are those of the apps that were reviewed, and nothing was changed.

**So this is not a proof for "apps with jods are the least code to review" as a goal.** The first half is measured: there is less code to read. That it makes the review clearly better or cheaper is not shown.

## What it shows

- **Less code to read:** 15 to 18% fewer lines read, and 12 to 15% fewer tokens of code. This is the clearest difference, and all ranges are above 0
- **The review is not worse with jods,** as far as these bugs can show it. The reviewers got no guide and no documentation, and found as much as in the versions with the well-known libraries
- **The saving in work is small.** Output tokens, where the model thinks and writes, are 3 to 7% lower, and both ranges include 0. The price is 9% lower against both (ranges 2 to 15%)

## What it does not show

- **That the lead in tokens comes from less code.** Most of it comes from extra requests. A review needs three requests to the model, and each one sends everything so far again. All 20 jods reviews took three. Five Preact reviews and one React review took a fourth, for one more look into a file or a list of files, and used about 42,000 and 43,000 tokens. Among the reviews with three requests, jods needs 3% fewer input tokens than Preact and 3% fewer than React (each task counted the same). Three of the five Preact ones are from one app, so whether the fourth request has to do with the library cannot be told
- **A saving in output tokens.** It changes with the task. "orders": the same as Preact, 11% fewer than React. "timers": 7% fewer than Preact, 2% more than React
- **Differences in found bugs.** The bugs were too easy: four of the six were found in every review of every version. Everything hangs on `sent-twice` and `next-paused`
- **Why React is behind.** Three of its six misses are `sent-twice`, all in "orders", and three are `next-paused`, all in one app. Two of the `sent-twice` misses are in `react-orders-2`. There a comment of the builder says that the fields are disabled while sending, which may have hidden the bug. No other app has such a comment. 47 against 42 of 48 is also possible by chance (p = 0.11, even when all reviews count as independent)
- **"packing",** where jods saves the most code. It was left out because no app with jods passed all tests there (0 of 3, Preact 3, React 2; with the corrected tests React 3). The plan only says that this is bad for jods. It is also good for jods: its weakest task is not in the test, where each of its three apps failed a test
- **Bugs that jods makes impossible** by saving and undo of its own. They were left out, because each bug had to be possible in all versions
- People, large apps, reviews of a change, stronger or other models

## Each bug, found of 8

| Bug | jods | Preact | React |
| --- | ---: | ---: | ---: |
| `poll-stops` | 8 | 8 | 8 |
| `stale-warning` | 8 | 8 | 8 |
| `sent-twice` | 8 | 8 | 5 |
| `next-paused` | 7 | 6 | 5 |
| `remove-namesake` | 8 | 8 | 8 |
| `undo-place` | 8 | 8 | 8 |

## Each app, five reviews

| App | Lines | Bugs found, of 12 | False alarms, in all | Input tokens | Output tokens |
| --- | ---: | ---: | ---: | ---: | ---: |
| `jods-orders-1` | 257 | 12 | 1 | 26,174 | 5,633 |
| `jods-orders-2` | 303 | 12 | 2 | 26,727 | 6,659 |
| `preact-orders-1` | 318 | 12 | 0 | 29,810 | 6,008 |
| `preact-orders-2` | 289 | 12 | 1 | 36,185 | 6,246 |
| `react-orders-1` | 286 | 11 | 1 | 26,791 | 6,617 |
| `react-orders-2` | 337 | 10 | 0 | 30,509 | 7,262 |
| `jods-timers-1` | 177 | 11 | 0 | 24,483 | 3,578 |
| `jods-timers-2` | 197 | 12 | 0 | 24,746 | 3,633 |
| `preact-timers-1` | 286 | 12 | 0 | 25,755 | 3,471 |
| `preact-timers-2` | 237 | 10 | 0 | 28,645 | 4,289 |
| `react-timers-1` | 254 | 12 | 2 | 25,736 | 3,991 |
| `react-timers-2` | 287 | 9 | 0 | 25,659 | 3,075 |

## False alarms

There were 7 in 60 reviews, so nothing can be said about differences. The 12 reviews of apps without a planted bug had 3: jods 1, Preact 0, React 2. No reviewer claimed a planted bug that was not there.

The reviewers also found real bugs that nobody planted and that the hidden tests do not notice. For example, `jods-orders-1` and `preact-orders-1` empty the form after sending, with everything that was typed while the order was on its way. `react-orders-2` only loads the first 20 products. These are bugs of the agents that wrote the apps, and are not counted as false alarms.

## What went on

- **No review was discarded or started again.** All 60 gave an answer, none looked outside of its folder
- One try-out before, as planned, with an app that is not in the test. It worked, and no script was changed after it before the reviews ran
- **One script was changed after the results were known:** `summary` printed "held" and did not check for "may be chance", as the README asks for. Now it does. This made the verdict weaker, not stronger. The numbers are the same
- The numbers about requests and about single tasks were looked at after the results. They explain, they do not decide
- **Checked by a second agent after the results:** the plan was pushed at 02:38 UTC, the first review started at 02:41. The numbers of all 60 reviews are the same as in the transcripts. In all 9 reviews with a missed bug, the text really does not mention it, so the judge took nothing away. The judge was not fully blind: pieces of code such as `state.timers` or `?disabled` were still in some reviews
- Every review, each point and each verdict is in [runs.json](./runs.json)

## If somebody goes on

A better test needs harder bugs, so that about half are found, many more apps, "packing", and changes to an app (a diff) instead of whole apps, because that is what people review. The number of apps matters more than the number of reviews for each app. A rough simulation, with guessed differences between apps and bugs, and three or four bugs in each app of which half are found:

| Apps for each version | Reviews for each app | Reviews in all, three versions | 15 points are seen | 10 points are seen |
| ---: | ---: | ---: | ---: | ---: |
| 4 (as here) | 4 | 48 | 37% | 26% |
| 16 | 4 | 192 | 84% | 56% |
| 30 | 3 | 270 | 96% | 73% |

Input tokens are a poor measure for small apps: most of them are the same in every review, whatever the code. Whoever does it should write a new plan first and not add runs to this one.
