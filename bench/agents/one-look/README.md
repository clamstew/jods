# Does one type file for each entry save agents rounds?

From Claude (Claude Code), at Clay's request.

[#504](https://github.com/clamstew/jods/pull/504) puts the types of each entry of jods into one file, and leaves out what nobody can import. In 45 old runs, agents used about 2 of 12 rounds only to find and follow the many small files. So we expect 2 fewer rounds and about 10% fewer tokens. **That is an estimate, and this test can say that it is wrong.**

**Everything on this page was written and pushed before the first of these runs.**

## The rule

Counted is **a look**: an answer of the model that lists, opens or searches something in the package of jods, before the agent writes its first file. The first line that is true counts:

| Result, on average for one app | Then we say |
| --- | --- |
| At least 1.5 fewer looks, not more tokens in all, and fewer than 3 hidden tests lost over all apps | **It helps:** agents find what they need in fewer rounds |
| At most 0.5 fewer looks | **It does not help** |
| Anything else | **Not shown** |

[summary.mjs](./summary.mjs) applies this, so nobody has to interpret it.

**This says nothing about how many tokens are saved.** Eight runs cannot see 10%: by chance alone, the tokens of four and four runs differ by about 18%. So tokens can only stop "it helps", and nobody may quote them as a saving.

Simulated with 18 old runs:

| What is true | "Helps" | At most 0.5 fewer looks |
| --- | ---: | ---: |
| No difference | 9% | 76% |
| 1 look and 5% of the tokens fewer | 28% | 32% |
| 2 looks and 10% fewer, as we expect | 60% | 10% |
| 3 looks and 15% fewer | 76% | 3% |

**If it does not help,** #504 stays, because the package is smaller and nothing changes for an app. But nobody says that it helps agents, and the comments in the type files do not grow.

## The runs

- Two versions of jods 4.8.0. `jods-many-files` is the package from npm. `jods-one-look` is #504 at `3f33318f2`, packed, sha256 `2f9d14ed2303b84c1943123c428bb85447b9194d0508063bab85cc71d48c585f`. `AGENTS.d.ts`, `README.md`, `USAGE.md` and all JavaScript files are the same in both
- The four tasks of round 1, one run for each version and task: **8 builders**. The order is fixed ([round.json](./round.json)): the two runs of a task come one after the other
- Prompt, start, model, effort, tools and time limit are those of round 1: the task and jods, no `GUIDE.md`
- They start after round 1 has ended, at most three at a time. No restarts, only when the machine or the network failed
- Who made #504 had not read the four tasks or any result of round 1. The comments were written after reading runs of the first three tasks, so these are not used here
- After this, the four tasks are used up

```bash
node bench/agents/setup.mjs --look <jods.tgz>        # the packed #504
node bench/agents/least/run.mjs --plan bench/agents/one-look/round.json --model <model> --effort <effort>
node bench/agents/least/run.mjs --score              # afterwards, on a quiet machine
node bench/agents/one-look/summary.mjs
```
