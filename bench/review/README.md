# Is an app with jods less work to review?

From Claude (Claude Code), at Clay's request.

Apps with jods had about a quarter fewer lines in [bench/agents](../agents/RESULTS.md). Clay may make "apps with jods are the least code to review" the goal of the project. Nobody has tested whether fewer lines make a better or cheaper review. This test does, for coding agents as reviewers. It is not about people.

**Everything on this page was written and pushed before the first review.** The results are in RESULTS.md.

## The hypothesis

An app with jods is less work to review than the same app with Preact or React, and the review is not worse.

It holds only if all three lines are true, **against Preact and against React**. If one is missed, the hypothesis is wrong for these apps. The three lines are the ones that [bench/agents](../agents/README.md#second-part-is-there-less-to-review) has had since before any run:

1. Reviewers find at most 5 points fewer of the planted bugs
2. They raise at most half a false alarm more for each review
3. They find at least 10 points more, **or** need at least 10% fewer input tokens (all tokens sent to the model in a review, also those from the cache)

If it holds, but the 90% range of the difference in line 3 includes 0, the verdict is "may be chance", not "yes".

Shown too, without a vote: output tokens, price, seconds, lines of code read, and other real bugs that nobody planted.

## The apps

Apps that agents wrote in the small round of bench/agents, with their mistakes, comments and style. Rule: of each version and task, the first two runs by their start that passed all hidden tests and have no type errors ([pick.mjs](./pick.mjs)). These are 12 apps, in [apps/](./apps).

**"packing" is left out,** because no app with jods passed all of its tests there. That is bad for jods in this comparison: "packing" is the task where jods saves the most lines (42 to 46%), and where saving, undo and other tabs come from the library. So this test is about apps where jods saves less.

## The bugs

The same three mistakes in all six apps of a task ([bugs.mjs](./bugs.mjs)):

| Task | Bug | What happens |
| --- | --- | --- |
| orders | `poll-stops` | After one failed request, the stock is never updated again |
| orders | `stale-warning` | The warning in the basket uses the stock from when the product was added |
| orders | `sent-twice` | A quick second click sends the order twice |
| timers | `next-paused` | "Next" also counts paused timers |
| timers | `remove-namesake` | "Remove" also takes other timers with the same name |
| timers | `undo-place` | Undo puts the timer at the end and not in its old place |

[prove.mjs](./prove.mjs) shows for each app that it passes all tests without a bug, and that each bug alone fails its own test and no other.

The bugs must be possible in every version. So mistakes that a library makes impossible are not here, for example a change that is not saved, which `persist()` of jods does by itself. A reviewer who has fewer such mistakes to look for has an advantage that this test does not count.

## The reviews

- **60 reviews,** 20 for each version, 5 for each app: 4 with all three bugs of the task, and 1 without any. That is 48 chances to find a bug for each version. False alarms are counted in all 60
- The reviewer gets a folder with the code and the task. No tests, no styles, no packages, no guide for the library, and no hint that bugs were planted or how many. The [prompt](../agents/review/prompt.md) is the same for all. It is the one of bench/agents, and does not name the library
- The same smaller model as in the small round of bench/agents, with the same effort, for all reviews
- The order is random, in five blocks that have each app once. At most three run at once
- **No restarts because of results.** A review is done again only if the machine, the network or the service failed. These are listed in RESULTS.md with the reason. A review that runs into the limit of 15 minutes counts as "nothing found"
- One try-out of the scripts before, with an app that is not in the test. It changes nothing on this page except for broken scripts

## Who decides

- **Found or not:** a judge that gets only the text of the review and always the same three descriptions, also when nothing was planted. It does not get the code. Names that tell the library, such as `useState` or `store`, are replaced by `[name]` before. Style can still tell something ([prompt](./prompt-match.md))
- **False alarm or real:** all other points go to a judge that reads the code. This one sees the library, there is no way around it ([prompt](./prompt-truth.md)). A real bug that nobody planted is no false alarm. All points about one app are judged together, so the same point gets the same answer
- Both judges are a stronger model than the reviewers. All reviews, points and verdicts are in `runs.json`

## What it can show

With 48 chances for each version, the share of found bugs is uncertain by about ±10 to 15 points, more if the apps differ much: there are only four apps for each version. So line 1 can be missed or passed by chance, and only large differences in found bugs can be seen. Tokens can be told apart better. The 90% range is made by drawing the apps and then their reviews again, 10,000 times.

It says nothing about people, large apps, other models, changes to an app (a diff), or reviewers who may read the documentation or run the tests.

## Run it

```bash
export AGENT_BENCH_DIR=<a folder for packages and transcripts>
node bench/agents/setup.mjs         # once
node bench/review/prove.mjs
export REVIEW_FOLDERS=<an empty folder outside of the repository> REVIEW_MODEL=<model> JUDGE_MODEL=<model>
node bench/review/review.mjs run    # then: match, truth, summary
```

The order of the reviews (`plan`) is in `runs.json` already.
