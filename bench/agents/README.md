# Does jods help a coding agent write a correct app?

Agents build the same three small apps with jods, Preact, React, or lit-html on plain objects. Each builder gets the task and a guide of the same length. Then a fresh agent changes the app. Tests that no builder has seen count what works. This is part 2 of [#304](https://github.com/clamstew/jods/issues/304).

**It is made to be able to say no.** The rules below were written before any builder ran. No builder has run yet.

## The pass line

Compared are the averages over the three tasks, each with its change. Every task counts the same.

| Result | Then |
| --- | --- |
| jods passes **at least 10 points more** hidden tests than lit-html on plain objects | Keep "best for agents" |
| jods needs **at least 25% fewer output tokens** than lit-html on plain objects, not more tokens in all, and its tests are at most 1 point lower | Keep "best for agents" |
| Preact or React passes at least 5 points more than jods, or is at most 1 point lower and needs 25% fewer output tokens | **Drop "best for agents"**, even if jods beats plain objects |
| jods is more than 5 but less than 10 points ahead of plain objects, or is 10 ahead but the 90% range of the difference includes 0 | Run five more of everything, **once**. If it is still so, drop it |
| Anything else, so also "all of them are good" | **Drop "best for agents"**, and skip the new core |

"Drop" means: change the goal in the constitution and the texts that say it, as the constitution asks for. `summary.mjs` applies this table, so nobody has to interpret it.

The first two lines are from the issue. We added three things to it: tokens may not be bought with failed tests, Preact and React count too, because "best" means better than those as well, and there is one rule for a result in between.

**If every version passes nearly everything, jods has lost.** Above 90%, plain objects cannot be beaten by 10 points any more, and then only tokens can save the claim. That is on purpose: it would mean that agents do not need the help. Do not make the tasks harder afterwards.

## What is measured

- **Hidden tests** in Chrome, 17 or 18 for each task and 5 or 6 more for each change. The tests are the same file for all versions. After a change, the old tests run again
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
cd /tmp/app-<id>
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

A full round is 4 versions × 3 tasks × 5 runs × 2 (task and change) = **120 builders**. Everything is kept in `/tmp/agent-bench` (or `AGENT_BENCH_DIR`), with the code and the transcript of each run in `results/`.

**Rules for the person or agent who runs it**

- One model and one effort for all runs of a round. Choose them before the first run and write them down
- Mix the order of the versions, and run no more than two or three builders at a time
- Score when the machine does nothing else. A test that fails is tried once more, and `secondTry` counts those that needed it
- A builder that stops half way counts as it is. Run it again only when the machine or the network failed, and write that down
- Do not change tasks, guides, tests or the pass line after the first run. If a test turns out to be wrong, say so, fix it, and score **all** kept apps again
- Report every run, also the bad ones

**Builders stay blind.** They must not know that libraries are compared, or that tests exist:

- The folder is outside of the repository and called `app-` with random letters. The prompt ([prompt.md](./prompt.md), [prompt-followup.md](./prompt-followup.md)) differs only in folder and library
- Use `claude -p` as above. A subagent of a longer session may get messages of that session, and these talk about jods
- `summary.mjs` lists runs whose tool calls name other folders, and packages that were added. Read these transcripts, and leave out a run that has seen the repository or another app

## Is it fair?

**The tests can be passed.** [solutions/](./solutions) has apps that pass everything, with no type or console errors. **The tests can fail.** [broken.mjs](./broken.mjs) has common mistakes, and for each the test that notices it. One mistake fails at most six tests, so none counts far too much.

```bash
node bench/agents/prove.mjs                  # all of it, about ten minutes
node bench/agents/prove.mjs preact/packing   # one, with its mistakes
```

**The guides** have the same parts in the same order, and 807 to 839 words. They come from the documentation of each library. Differences that remain:

- jods has saving, other tabs and undo built in, so its guide shows them. The others say to use `localStorage` and the `storage` event. This helps jods in "packing", less in "timers", and not at all in "orders"
- The guides for React and Preact show how to ignore a late answer, because their docs do. The one for jods does not, because its docs do not. This helps the others in "orders"
- jods is young. Models know React and Preact by heart, and have hardly seen jods. That is how it is for users too
- The packages in `node_modules` have their own README and types, and builders may read them

**The versions** are jods 4.5.0, Preact 11.3.0 with signals 2.12.0, React 19.3.1 and lit-html 3.3.3, all with the same Vite and TypeScript. The scripts pin these, but not what Vite itself needs.

**What it cannot show:** large apps, other models than the one used, work with a person who answers questions, and how an app looks. All tasks and tests were written by one agent that knew the goal of jods, and that also wrote the solutions.

## Side question: classes only, or a short form too?

`jods-both` is jods with one more part in the guide: ``define("my-tag", () => html`...`)``, for components that only show something ([#371](https://github.com/clamstew/jods/issues/371)). It is a small file in the template, not part of jods. It has no part in the verdict above. Its own pass line is from #371, written before any run:

- **Merge it** if it passes at least as many tests as `jods`, with at least 10% fewer lines or tokens
- **Do not merge it** if it passes fewer, or if builders often use it for components with state or clean-up of their own. That needs a look at the code
- **In between,** it stays a proposal

Run it like the others: `node bench/agents/new-run.mjs jods-both packing`. Its guide is about 130 words longer.

## Second part: is there less to review?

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
cd /tmp/app-<id>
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

Here jods is not smaller than plain objects. It saves the most in "packing", with undo and two tabs built in, and loses that again when the page has to say that saving failed: `jods/persist/local` cannot report it.

These apps have a few hundred lines. They cannot show what happens in a large code base.
