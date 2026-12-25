# Does jods help a coding agent write a correct app?

Agents build the same three small apps with jods, Preact, React, or lit-html on plain objects. Each builder gets the task and a guide of the same length. Then a fresh agent changes the app. Tests that no builder has seen count what works. This is part 2 of [#304](https://github.com/clamstew/jods/issues/304).

**It is made to be able to say no.** The rules below were written before any builder ran. The results are in [RESULTS.md](./RESULTS.md).

## The pass line

Compared are the averages over the three tasks, each with its change. Every task counts the same.

| Result | Then |
| --- | --- |
| jods passes **at least 10 points more** hidden tests than lit-html on plain objects | Keep "best for agents" |
| jods needs **at least 25% fewer output tokens** than lit-html on plain objects, not more tokens in all, and its tests are at most 1 point lower | Keep "best for agents" |
| Preact or React passes at least 5 points more than jods, or is at most 1 point lower and needs 25% fewer output tokens | **Drop "best for agents"**, even if jods beats plain objects |
| jods is more than 5 but less than 10 points ahead of plain objects, or the 90% range of a difference that decides, for or against jods, includes 0 | Run five more of everything, **once**. If it is still so, drop it |
| jods wins, but the lead that decided is gone without "packing": less than 5 points, or for tokens less than 10%. If both decided, both must be gone | Keep it only as "best for agents **in apps with saving and undo**" |
| Anything else, so also "all of them are good" | **Drop "best for agents"**, and skip the new core |

"Drop" means: change the goal in the constitution and the texts that say it, as the constitution asks for. `summary.mjs` applies this table, so nobody has to interpret it.

The first two lines are from the issue. We added three things to it: tokens may not be bought with failed tests, Preact and React count too, because "best" means better than those as well, and there is one rule for a result in between. An independent review before the first run added the last row and the range for all differences, not only for one.

**If every version passes nearly everything, jods has lost.** Above 90%, plain objects cannot be beaten by 10 points any more, and then only tokens can save the claim. That is on purpose: it would mean that agents do not need the help. Do not make the tasks harder afterwards.

## What is measured

- **Hidden tests** in Chrome, 17 for each task and 5 or 6 more for each change. The tests are the same file for all versions. After a change, the old tests run again
- **Tokens.** Output tokens decide, all tokens are shown too
- **Missed repaints:** failed tests with `[repaint]` in the name, which fail when the page shows old values
- Lines and characters of code, size of the JavaScript after gzip, type errors, errors in the console

## Run it

Needs Node 22, Playwright with Chromium (also a global one), and the `claude` command.

```bash
node bench/agents/setup.mjs                  # once: installs all versions, about 20 seconds
node bench/agents/new-run.mjs jods packing   # makes a folder, prints an id, the folder and the prompt
```

On a busy machine, set `AGENT_BENCH_RUN` to a script that waits for its turn and then runs the command it is given. The scripts start type checks, builds and tests with it.

Start the builder in that folder, and nothing else in it:

```bash
cd /srv/apps/<random>/app-<id>
claude -p "$(cat /tmp/agent-bench/prompt-<id>.txt)" --model <model> \
  --safe-mode --strict-mcp-config --no-session-persistence \
  --tools "Bash,Read,Write,Edit,Glob,Grep" --permission-mode dontAsk \
  --allowedTools "Read,Write,Edit,Glob,Grep,Bash(npm run *)" \
  --verbose --output-format stream-json < /dev/null > /tmp/agent-bench/<id>.jsonl
```

Score it, then give the result to a fresh builder for the change:

```bash
node bench/agents/score.mjs <id> --transcript /tmp/agent-bench/<id>.jsonl --clean
node bench/agents/new-run.mjs --followup <id>
node bench/agents/summary.mjs                # tables, and the verdict when all is there
```

When a test was wrong and is corrected, score the kept apps again. This only reads the folder of the round:

```bash
node bench/agents/rescore.mjs <folder of the round> <file for the results> packing orders
```

### Start with a small round

36 builders: 4 versions × 3 tasks × 3 runs, **without changes**, with a smaller and cheaper model that makes more mistakes. Then `node bench/agents/summary.mjs --first`. Do one run of each first (12), to see that everything works.

- **Stop and drop the claim** if jods is less than 5 points ahead of lit-html and does not save 15% of the output tokens with tests at most 1 point lower, or if Preact or React is 5 points ahead and the 90% range is above 0
- **Otherwise go on** with the full round and the model that people use for such work. Start it from zero (another `AGENT_BENCH_DIR`): runs of two models are never mixed

The small round can end the matter, but it cannot keep the claim. A strong model may pass nearly everything, and then nobody can be 10 points ahead. A weaker one leaves room to see a difference, but a lead there says nothing yet about stronger ones.

What can be seen depends on how much single runs differ, which nobody knows yet. Simulated, when one run varies by 5, 8 or 12 points (standard deviation):

| Round | Builders | 90% range of a difference | Found 4 times out of 5 |
| --- | ---: | --- | --- |
| Small: 3 runs, no changes | 36 | ±4, ±6, ±9 points | 6, 9, 14 points |
| Full: 5 runs with changes | 120 | ±3, ±4, ±7 points | 4, 7, 10 points |
| Extended: 10 runs with changes | 240 | ±2, ±3, ±5 points | 3, 5, 7 points |

If jods is really 10 points ahead, the small round stops by mistake in about 1 of 60, 1 of 11 or 1 of 5 cases, unless tokens save it. For output tokens that vary by 25 to 40% between runs, the range is about ±19 to ±31% in the small round and ±12 to ±20% in the full one. So a saving of 25% is only just visible.

### The full round

A full round is 4 versions × 3 tasks × 5 runs × 2 (task and change) = **120 builders**. Everything is kept in `/tmp/agent-bench` (or `AGENT_BENCH_DIR`), with the code and the transcript of each run in `results/`.

**Rules for the person or agent who runs it**

- One model and one effort for all runs of a round. Choose them before the first run and write them down
- Mix the order of the versions, and run no more than two or three builders at a time
- Score when the machine does nothing else. A test that fails is tried once more, and `secondTry` counts those that needed it
- A builder that stops half way, also at a time limit, counts as it is. Its tokens are then added up from its messages. Run it again only when the machine or the network failed, and write that down
- Do not change tasks, guides, tests or the pass line after the first run. If a test turns out to be wrong, say so, fix it, and score **all** kept apps again
- Report every run, also the bad ones
- **Do not start a round again.** That happened twice at the beginning, see below, and once in the round for the short form, see "One exception". It must not happen again: who repeats a round until nothing goes wrong can also repeat it until the right version wins. The prompt is final. A builder that stumbles counts as it is, for every version. Only a single run may be done again, and only when the machine or the network failed

**Builders stay blind.** They must not know that libraries are compared, or that tests exist. The command above lets them read files outside of their folder too, so keep `AGENT_BENCH_DIR` and the clone of this repository out of `/tmp`, or on another machine. `setup.mjs` stops when compiled tests lie in `/tmp`, or when builders would find something of ours above their folder:

- The folder is `/srv/apps/<random>/app-<id>`, or under `AGENT_BENCH_APPS`. Tests and their results never leave `AGENT_BENCH_DIR`. The prompt ([prompt.md](./prompt.md), [prompt-followup.md](./prompt-followup.md)) differs only in folder and library
- The prompt says which shell commands work, and that they still work after another one was denied. Without that, builders tried `ls && cat ...`, were denied, took the whole shell for closed, and never ran the type check or the build. The first round was stopped for this after four builders. In the second, one of twelve still did it. Both were started again from zero, before anything was scored. That one built with jods. So the twelve of the second round are scored too, after the real ones and with the same script, and their table is published next to the real one, with that run marked. They do not count for the verdict, but everybody can see whether starting again helped jods
- Use `claude -p` as above. A subagent of a longer session may get messages of that session, and these talk about jods
- `summary.mjs` and `run-round.mjs` list runs whose tool calls name other folders, and packages that were added. Read these transcripts, and leave out a run that has seen the repository or another app

## Is it fair?

**The tests can be passed.** [solutions/](./solutions) has apps that pass everything, with no type or console errors. **The tests can fail.** [broken.mjs](./broken.mjs) has common mistakes, and for each the test that notices it. One mistake fails at most six tests, so none counts far too much. **Unusual apps pass too:** [react/orders-unusual](./solutions/react/orders-unusual) and [lit-html/packing-unusual](./solutions/lit-html/packing-unusual) are built in quite another way.

```bash
node bench/agents/prove.mjs                  # all of it, about 20 minutes
node bench/agents/prove.mjs preact/packing   # one, with its mistakes
```

**The guides** have the same parts in the same order, and 916 to 949 words. All four show how to load and save with damaged data and a full storage, how to follow other tabs, and how to ignore a late answer. Differences that remain:

- jods has saving, other tabs and undo built in, so its guide has less to explain there. This helps jods in "packing", less in "timers", and not at all in "orders"
- lit-html gets one hint more: a row that is moved can lose the focus. The other three keep it
- jods is young. Models know React and Preact by heart, and have hardly seen jods. That is how it is for users too
- The packages in `node_modules` have their own README and types, and builders may read them. Only `USAGE.md` of jods is taken out (`setup.mjs`): it is a text for coding agents with a finished list app that has saving and undo, so nearly the task "packing", and it names traps. Preact, signals, React and lit-html bring nothing like it, and it would be a second guide for one version. Real users do get it, so a round says nothing about how much that file helps

**The versions** are jods 4.6.0, Preact 11.3.0 with signals 2.12.0, React 19.3.1 and lit-html 3.3.3, all with the same Vite and TypeScript. The scripts pin these, but not what Vite itself needs.

**What the review changed before the first run.** The tests for a full and for a damaged storage asked for something that no task said, and that `persist()` does by itself. They were 3 of 18 tests in two of the three tasks, about 10 points in the average, as much as the pass line. Now the tasks say it, all guides show it, and damage is one test instead of two. "Sends an order only once" clicked twice without letting the page draw in between, which no user can do and which only failed apps that draw later, such as React.

**What was changed after the runs.** On 2026-12-25, eight tests in "packing" and "orders" were corrected, because they failed apps that were right, and all kept apps were scored again. This helps the other libraries and not jods, which then passes the fewest tests. The reasons and both numbers are in [RESULTS.md](./RESULTS.md#eight-tests-were-corrected-on-2026-12-25).

**What it cannot show:** kinds of apps that are missing here: lists that are loaded from and changed on a server, forms with many checks, several pages with addresses, dialogs, large tables, sign-in. All three tasks are one page with one list, and two of them save in the browser. Also large apps, other models than the one used, work with a person who answers questions, and how an app looks. All tasks and tests were written by one agent that knew the goal of jods, and that also wrote the solutions.

## Four new tasks, to measure with once

The question here is another one: does a guide help an agent with apps that the guide does not know? A guide that was written after the three tasks above cannot be measured with them. So there are four more, about other things:

| Task | What it needs | Tests |
| --- | --- | ---: |
| [camp](./tasks/camp/TASK.md) | A form with four steps. Later questions and checks depend on earlier answers | 18 |
| [repairs](./tasks/repairs/TASK.md) | A list from a server that fails now and then: retry, more pages, changes that count before the server answers | 19 |
| [bikes](./tasks/bikes/TASK.md) | A list whose choices and pages are in the address, so that Back, Forward, reload and links work | 19 |
| [concert](./tasks/concert/TASK.md) | Sorting with the mouse and the keyboard, and two views of the same data that stay in step | 17 |

**They are for one round only.** After it they are known, like the first three. Nobody may write or change a guide, the docs or an example because of these tasks or of what builders got wrong in them, and then measure with them again. The next question needs new tasks. Do not read them before you change a guide that is still to be measured.

**Who wrote them.** An agent that had not read the guide or the docs of jods, only this README, the first three tasks with their tests, and the scripts. The texts say what a user sees and does, and name no library.

**What is different.** The elements have no `data-testid`. The tests find them by role, label and visible text, and each task fixes these in a table. `new-run.mjs` changes a few words in the prompt for this, the same for all versions. There are no changes (`FOLLOWUP.md`) for these tasks, and `summary.mjs` counts them only with `--round`: its other verdicts are about the first three.

**Is it fair?** Each app was built twice, and both pass all tests: with React, and without any library ([solutions/plain](./solutions/plain)). The two are built in different ways. For example, one sorts with the browser's own drag and drop, and the other follows the pointer. Each of the eight apps was then broken in three ways that happen in a hurry, and for each of the 24 mistakes a test fails (`broken.mjs`). A reviewer also built each app with jods 4.6.0, to see whether a task or a test stands in its way: all 73 tests passed. Those four are not kept in `solutions/`.

```bash
node bench/agents/setup.mjs                           # as above, once
node bench/agents/prove.mjs plain/camp react/camp     # two apps with their mistakes
node bench/agents/new-run.mjs react camp              # a folder for a builder, as above
```

## jods against jods: does a short form help?

A separate question for [#371](https://github.com/clamstew/jods/issues/371), with no part in the verdict above: do agents do better when a component can also be one function, ``define("todo-app", () => html`...`)``? Classes stay either way.

**Written before the first run:**

- Two versions, both jods 4.6.0: `jods` (classes only) and `jods-both` (the same, and `define()`)
- `define()` is a small file in the template, [lib/define.ts](./templates/jods-both/lib/define.ts), that makes a class. Nothing else is added. It is not counted as code of the app, because it would be part of jods
- Its guide has the same parts and about the same length (952 words, `jods` has 925). It shows the short form first, and classes for state of its own and for things to start and stop. The page to start from, `src/main.ts`, is the same page in the short form
- Code that a builder puts next to `src/`, for example into `lib/`, counts as code of the app too. For a changed file of the template, what was added counts. `summary.mjs` names every such run
- 3 tasks, 5 runs each, no changes: **30 builders**. All are new, the runs of the small round do not count. Same model and effort as there, same tests, mixed order, two at a time. No restarts: a builder that stumbles counts as it is

**One exception.** This round was started again from zero once, because of an objection of the fairness reviewer and not because of a result. `jods-both` had no page of its own to start from: its builders started from the page with a class, while their guide starts with `define()`, and that pulled them away from the short form. The objection was read after eight builders had finished and while two were running. These two were stopped. None of the ten was scored, and they are kept. There is no other exception.

**The pass line,** unchanged since before the first start. Merge the short form as an option only if both are true. Otherwise it is not merged for now:

- It passes at most 1 point fewer hidden tests than `jods`
- It needs at least 10% fewer output tokens, **or** at least 10% fewer tokens of code, and the 90% range of that saving does not include 0

Reported too, but without a vote: how many builders used the short form at all, and for what.

What was known at that time: the test "typing goes on while another tab changes the list" can be faster than a person, and then fails apps that save a moment later. It is the same for both versions and was left as it is.

```bash
node bench/agents/new-run.mjs jods-both packing      # and score.mjs, as above
node bench/agents/summary.mjs --short                # tables, and the verdict
```

## jods 4.7.0 against itself: does a page for agents save tokens?

In the runs so far, most of the extra tokens of jods came from reading its package ([RESULTS.md](./RESULTS.md)). So the package gets `AGENTS.d.ts`, one page with the main entries, a pointer to it at the top of the main type files and of `package.json`, and more in the comments where builders searched longest. This asks whether that helps. It has no part in the verdicts above.

**Written before the first run:**

- Two versions, both jods 4.7.0. `jods-npm` is the package as npm has it, with `USAGE.md`. `jods-page` is the same with the new files. Only comments in type files, source maps, `package.json` and the new page differ, no JavaScript file does
- Same three tasks, same hidden tests, same prompt, and the same guide for both. It is the guide of the small round and still says 4.6
- 6 runs for each version and task, no changes: **36 builders**. Same model and effort as in the small round. Random order in six blocks, each with every version and task once. At most three at a time
- The packed file of `jods-page` has the sha256 `c9da769ee86ede6e11a73b185f3b58fb53ea36abf8d9eca4f68494cfa765813d`. It is not changed during the round
- No restarts: a builder that stumbles counts as it is. Only a single run may be done again, and only when the machine or the network failed. A run that is thrown away is published with its reason

**The line.** The page has reached its goal only if all three are true:

- `jods-page` needs **at least 25% fewer tokens in all** than `jods-npm`, as the average over the three tasks
- The 90% range of that saving does not include 0
- It passes at most 1 point fewer hidden tests

Simulated with the 24 runs of jods 4.6.0 that we have (all tokens vary by about 28% between runs of one task): the 90% range is about ±10 points wide. A true saving of 25% is told from none 19 times out of 20, but gets above the line only every second time. A true saving of 30% gets there 3 times out of 4, one of 15% in 1 of 11 cases, and none at all in no case.

**What it cannot show.** The page answers what builders of these three tasks searched for, because no other runs exist. It names none of the tasks, and only says what is true for every app, but other apps may ask other questions. So the result can be better than it would be elsewhere.

Reported too, but without a vote: who opened the page and when, and what builders still looked up after it.

```bash
# <jods.tgz>: tag v4.7.0 with the changes of this pull request in src/, package.json and AGENTS.d.ts, then build and npm pack
node bench/agents/setup.mjs --page <jods.tgz>
node bench/agents/new-run.mjs jods-page packing      # and score.mjs, as above
node bench/agents/summary.mjs --page                 # tables, and the line
```

## Round 1: does the guide help with apps it does not know?

The npm package gets a short guide for agents, `AGENTS.d.ts`. It saved 12.6% of all tokens with the three old tasks, but it was written from what agents searched for in just these. [#486](https://github.com/clamstew/jods/issues/486) asks again with the four new ones.

**Written before the first run:**

- Two versions, both jods 4.7.1. `jods-without` is the package as npm has it, with its `README.md` and `USAGE.md`. `jods-with` is the same with the guide as it is on main at `d8d59efef`: `AGENTS.d.ts`, the pointers to it, and the longer comments in the type files. No JavaScript file differs
- The packed file of `jods-with` has the sha256 `571e4dc35cb2f13f5ccce4a06a5e41e714926d84cb70d88d1f87044ab27f6ec2`. Nobody changes the guide before the round is over. Its author prepared and runs this round, and knows of the new tasks only the table above, not their texts or tests
- **Builders get the task and jods, and nothing else.** That is new: until now, each got a `GUIDE.md` of 900 words in the project, and started from a page with a component. Users have neither. So the page to start from is plain HTML, and the prompt says "Use the library jods. It is installed already" instead of naming a guide. It says nothing about the files in the package. **So no number of this round can be compared with the 12.6% or any other number from before.** Only the two versions here can be compared with each other
- 4 tasks, 10 runs for each version and task, no changes: **80 builders**. Same model, a small current one, and same effort and tools as in all rounds before. Random order in ten blocks, each with every version and task once. At most three at a time, 40 minutes each
- No restarts: a builder that stumbles, stops half way or does not use jods counts as it is. Only a single run may be done again, and only when the machine or the network failed. It is published with its reason
- Nobody looks at tokens or tests before all 80 have ended, and none is added afterwards

**How it is counted.** Each task counts the same, whatever its size. "All tokens" are those that `claude` reports for the whole run: input, read from and written to the cache, and output. Tests are those that pass, in %, of all hidden tests of a task. The 90% range comes from drawing the runs of each task and version again, 5,000 times. `summary.mjs --round` does all of it.

**The main question** is all tokens. Tests are there so that nobody saves tokens with worse apps. The first row that is true counts:

| Result | Then we say |
| --- | --- |
| At least 10% fewer tokens in all, the 90% range is above 0, and tests at most 1 point lower | **The guide helps with new apps** |
| Or tests at least 3 points higher, their 90% range is above 0, and at most 10% more tokens | **The guide helps with new apps** |
| The whole 90% range of the saving is below 10%, and tests are less than 3 points higher. Or the whole 90% range of the tests is below 0 | **The guide does not help with new apps** |
| Anything else | **Not shown,** neither the one nor the other. Nobody may say that it helps, or that it does not |

If it does not help, #486 and the table there say so. Then more or other text in the guide is not the answer: first the API and the messages of jods change, and there is a second round with other tasks. Whether the guide stays in the package is not a result of this table. The owner of jods decides that after the second round.

**What a round of this size can see.** The first plan, also from before any run, had 5 runs for each version and task, and said "does not help" at less than 5% saved. Simulated, that would have called a guide that really saves 12.6% useless in 22 to 30% of all rounds. With 10 runs, the most we do, it was still 14 to 21%, and at most 10% was asked for. So there are 10 runs now, and "does not help" needs evidence too: the range has to exclude a saving of 10%.

Simulated with the 60 runs of jods that we have. Single runs of one task differ by about 26% there. The second number of each pair is for runs that differ 1.4 times as much, because these builders have to find more by themselves:

| The guide really saves | "Helps" | "Does not help" | "Not shown" |
| --- | --- | --- | --- |
| nothing | 4 or 7% | 62 or 41% | 35 or 52% |
| 5% | 16 or 17% | 30 or 25% | 54 or 59% |
| 12.6%, as with the old tasks | 62 or 50% | 8 or 9% | 30 or 41% |
| 20% | 92 or 80% | 5 or 7% | 3 or 13% |
| 30% | 93 or 92% | 6 or 7% | 1 or 2% |

So a saving of 12.6% is seen in about every second round, and rarely called useless. The price is that a guide without any effect is often only "not shown". RESULTS.md has to say that in its first lines. The 5 to 7% in the last two rows come from tests that are lower by chance. If the tests of single runs differ a lot too (by 8 points instead of 3), a saving of 12.6% is seen in 38% of the rounds and called useless in 9%. The range is about 8 to 11 points to each side.

**A second model, only as a hint.** Does a stronger model still gain from the guide, or does it find its way alone? 2 more runs for each version and task with a larger current model from the same maker, with the same effort setting: **16 builders**, after the 80, in a folder of their own. Two runs say little, so there is no verdict and no claim, they are not mixed with the 80, and they are reported apart.

Reported too, without a vote: rounds, files of the package that were opened, searches, looks into the compiled JavaScript, failed type checks, in which round the guide, `USAGE.md` or `README.md` was opened (`lookups.mjs`), and which entries of jods the app imports, if any.

```bash
# <jods.tgz>: the package from npm, with the type files, source maps and AGENTS.d.ts from a build of
# tag v4.7.1 with the changes of main at d8d59efef in AGENTS.d.ts and src/, and the two lines in package.json
node bench/agents/setup.mjs --round 1 <jods.tgz>
node bench/agents/new-run.mjs jods-with camp         # and score.mjs, as above
node bench/agents/summary.mjs --round 1              # tables, and what we say. With --hint for the second model
node bench/agents/lookups.mjs                        # what builders looked up
```

The results: [RESULTS.md](./RESULTS.md#round-1-the-guide-with-four-new-tasks-2026-12-25).

## Round 2: jods 4.8.0 against everything new together

Round 1 showed what builders still look up, and [#486](https://github.com/clamstew/jods/issues/486) says what was changed for it. This round asks once for all of it: does the next jods need fewer tokens than 4.8.0, again with four new tasks?

**Written before the first run:**

- `jods-before` is 4.8.0 as npm has it, with `AGENTS.d.ts` and `USAGE.md`. `jods-after` is packed from `claude/round-2-package`, a branch only for this test. It is 4.9.0 with two changes that are not released: one page for agents instead of two, and errors that are easier to read ([#520](https://github.com/clamstew/jods/pull/520)). 4.9.0 itself has one type file for each entry ([#504](https://github.com/clamstew/jods/pull/504)), and #501, #510 and #514 about saving. If it helps, nobody can say which of these did it. Not in it: [#505](https://github.com/clamstew/jods/pull/505), an element that reads another store as a whole
- **[rounds/2.md](./rounds/2.md) has all commands, from an empty machine to the result.** [rounds/2.json](./rounds/2.json) has the order, the tasks, and the commit and sha256 of the packed file. `setup.mjs` stops when the file is another one, and `run-round.mjs` when something is missing there
- Everything else is as in round 1: the prompt, a start page of plain HTML, no `GUIDE.md`, at most three builders at a time, 40 minutes each, the same small current model and effort
- **20 runs for each version and task, 160 builders.** The first plan had 10. The number was doubled before the first run, because with 10 the answer stays open too often, see below. What we say for which result did not change
- **No restarts, and no stop because of the results.** Nobody looks at tokens or tests before the last builder has ended, and `summary.mjs` does not show them before. A round may only end early for a technical reason: the machine goes away, the network, the login or a limit fails. Then the complete pairs count: before and after of the same task, in the same line of the order. We say how many pairs there are and why it ended. With fewer than 10 pairs of a task there is no verdict
- Whoever makes the changes may not read the tasks and tests. Whoever writes those may not read the page
- **Two weak points, known before the first run.** The tasks went through a review of whether they are fair. It says that `pocket` slightly favours the new page. So the saving is shown for each task, and for the other three without it. And how hard the tasks are is a guess
- **A task that is too easy or too hard is named and stays in all numbers.** Too easy: every builder of both versions passes all tests. Then its tests say nothing, but its tokens do. Too hard: fewer than half of the tests pass on average, or more than a quarter of the builders do not finish. No task is changed, left out or replaced after the first run. The next round gets others
- It runs on one machine that does nothing else, from the first builder to the last score

**What we say.** The first row that is true counts:

| Result | Then we say |
| --- | --- |
| At least 10% fewer tokens on average, the 90% range is above 0, **the middle runs save at least 5% too**, and tests at most 1 point lower | **The new version helps with new apps** |
| Or tests at least 3 points higher, their 90% range is above 0, and at most 10% more tokens | **The new version helps with new apps** |
| The whole 90% range of the saving is below 10%, and tests are less than 3 points higher. Or the whole 90% range of the tests is below 0 | **The new version does not help with new apps** |
| Anything else | **Not shown** |

**The middle runs are new.** In round 1 the average said 21.5% and the middle runs about 13%, because a few runs were very expensive. So both stand next to each other from the start, each with its range. "Middle" is the median of all runs of a version and task. For both, the numbers of the four tasks are averaged for each version, and then the versions are compared. So a longer task counts a little more. The price is shown too, without a vote: it falls less than the tokens, because most of them come from the cache.

**What a round of this size can see.** Simulated 4,000 times for each row, with runs that differ as much as the 80 of round 1:

| The new version really saves | "Helps" | "Does not help" | "Not shown" | "Helps" with 10 runs |
| --- | ---: | ---: | ---: | ---: |
| nothing | 2% | 63% | 35% | 6% |
| 5% | 15% | 28% | 57% | 19% |
| 10% | 49% | 6% | 45% | 42% |
| 15% | 84% | 0% | 16% | 71% |
| 20% | 99% | 0% | 1% | 91% |

So 20 runs find a saving of 15% or more, and are rarely wrong when there is none. **A real saving of 10% stays a coin toss, with any number of runs,** because the line is at 10%.

4.8.0 has a guide already, so there is less left to save than in round 1. For the type files alone, #504 estimates about 10%. So **"not shown" is still a likely result, and it does not mean "useless".** The rule about the middle runs costs at most one point in each row.

**A larger model, only as a hint, and only if there is room for it.** 16 more builders after the 160, in a folder of their own. The verdict does not use them, and the round is complete without them. In round 1, only 3 of 8 opened the guide there. All 8 read `USAGE.md` and went on into the compiled JavaScript. Now the guide is `USAGE.md`. So here we count: how many open it, and how many still read `dist/*.js`? No verdict and no claim.

The results: [RESULTS.md](./RESULTS.md#round-2-jods-480-against-everything-new-together-2026-12-25).

## Svelte, Vue, Angular and Solid

The same three apps with four more libraries, to see whether jods needs the least code of all: [the plan](./least/README.md) and [the results](./least/RESULTS.md).

## Second part: is there less to review?

A similar test with apps that agents wrote, and with other bugs, is in [bench/review](../review/README.md).

Clay's goal for jods is that agents write less code, and that people and agents have less to review. So a fresh agent gets an app with planted bugs, only the code and the task, and lists what is wrong.

The app is the packing list from [solutions/](./solutions) with two more features, written the same way in all four versions. The same six mistakes are planted in each ([review/changes.mjs](./review/changes.mjs)):

| Bug | jods | Preact | React | lit-html |
| --- | --- | --- | --- | --- |
| A write is lost: a new name with the same length is not saved | yes | yes | yes | yes |
| Wrong rows: "Remove" also takes others with the same name | yes | yes | yes | yes |
| Undo takes back two quick changes at once | yes | yes | yes | yes |
| Leak: the timer of a removed row goes on | yes | yes | yes | **cannot exist**: rows are not components, one timer draws all |
| Missed repaint: a change from another tab is not shown | **cannot exist**: `persist()` does it | yes | yes | yes |
| Overwrite: another save uses the same key, and the list is lost | **cannot exist**: `persist()` keeps the keys of both | yes | yes | yes |

A bug that cannot exist is not planted and not counted as found. The verdict compares two versions only on the bugs that both have. "Cannot exist" means: not by this mistake. Other mistakes can still lose data in jods, or leave the page old.

**The pass line, written before any run.** Keep "less to review" only if all of this is true against each of the other three. Otherwise drop it:

- Reviewers find at most 5 points fewer of the bugs both versions have
- They raise at most half a false alarm more for each review
- They find at least 10 points more, **or** read at least 10% fewer tokens (all input tokens of the review)

```bash
node bench/agents/review.mjs new jods                    # folder and prompt for a reviewer
cd /srv/apps/<random>/app-<id>
claude -p "$(cat /tmp/agent-bench/prompt-<id>.txt)" --model <model> \
  --safe-mode --strict-mcp-config --no-session-persistence \
  --tools "Read,Glob,Grep" --permission-mode dontAsk --allowedTools "Read,Glob,Grep" \
  --verbose --output-format stream-json < /dev/null > /tmp/agent-bench/<id>.jsonl

node bench/agents/review.mjs judge <id> /tmp/agent-bench/<id>.jsonl   # prompt for a second agent that compares
node bench/agents/review.mjs score <id> <file with its answer>
node bench/agents/review.mjs summary
```

Five reviews for each version are 20 reviewers and 20 short judges. Give all judges the same model, run them in the folder of the review, and read their answers: a real bug that nobody planted is no false alarm.

`node bench/agents/review.mjs prove` shows that the correct app passes all tests, and that each planted bug breaks its own test and leaves the others alone. Only the overwritten list also breaks the test for two tabs.

## Third part: how does the code grow?

This needs no more runs. For each app, `summary.mjs` counts the tokens of code before and after the change (words and signs in `src/`, with comments, without CSS). A first version can be short because the library does much of this one task. The change shows what comes later.

**The pass line, written before any run:**

- Keep **"smaller code bases"** if the apps with jods have at least 10% fewer tokens of code after the change than with each of the other three, and pass at most 1 point fewer tests. Otherwise drop it
- Keep **"grows more slowly"** if the change adds at least 10% fewer tokens of code than with each of the other three. Otherwise drop it

The solutions in this folder already say something, though they are not the test, because one author wrote them all. Tokens of code, all three apps together:

| | Before the change | After | Added |
| --- | ---: | ---: | ---: |
| jods | 4,904 | 6,417 | 1,513 |
| lit-html on plain objects | 4,961 | 6,382 | 1,421 |
| Preact | 5,126 | 6,660 | 1,534 |
| React | 5,181 | not written | |

Here jods is not smaller than plain objects. It saves the most in "packing", with undo and two tabs built in, and loses that again when the page has to say that saving failed: `jods/persist/local` could not report it before 4.8.0 (`onError`, [#489](https://github.com/clamstew/jods/pull/489)).

These apps have a few hundred lines. They cannot show what happens in a large code base.
