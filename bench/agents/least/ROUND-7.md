# jods 7.0 and Svelte, and two ways to write a component

Part of [#773](https://github.com/clamstew/jods/issues/773). Written on 2027-01-02, before the first run.

**The questions**

1. Apps with jods 4.6 were as short as those with Svelte, but their builders used 2.4 times as many tokens (423,614 against 175,494, [RESULTS.md](./RESULTS.md)). Is that still so with 7.0?
2. The page for agents in the package began with `html` and `define()`, and since 7.0.0 it begins with `h`, `build()` and `reconcileList()`. Which of the two serves a builder better? Nobody has measured it
3. What do builders still get wrong with 7.0? 8.0 wants to make mistakes impossible, so it should start with those that happen

**The runs**

- Three groups: `jods-seven` (7.0.0, the guide uses `html` from `jods/web`), `jods-seven-h` (7.0.0, the guide uses `h`), and `svelte` with the guide and packages of before
- The three tasks of before, with their hidden tests. 4 runs for each group and task: **36 builders**. Model, effort and prompt are those of the recorded runs. Claude Code is newer, and this is why Svelte runs again and the recorded numbers are only shown next to it
- Four blocks of nine, mixed inside of a block ([round-7.json](./round-7.json)). If the round has to end early, it ends after a block
- Three at a time, 40 minutes each. Nothing is started again because of its result
- All three guides have the same parts and about the same length (913 to 969 words). Every example in the two new ones ran in a browser. `USAGE.md` is not in the package, as before, because it nearly has the app of "packing" in it. `AGENTS.d.ts` stays in, and it leads with `h`. A builder of the first group can find it

**The lines, drawn before**

- Question 1: the average over the three tasks of all tokens of a builder. 7.0 is **level** if it is at most 1.2 times Svelte
- Question 2: one way is **better** if its apps pass at least as many tests and its builders use at least 15% fewer tokens, or if it passes at least 3 points more tests with at most 5% more tokens. Else it is open, and the page can stay as it is
- Question 3 has no line. Each failed test is looked up in the code of the app, and the cause is written down

**What speaks against it:** 4 runs are few, and a range of about ±20% of the tokens is to be expected. The guides are mine, and I have written for jods for weeks. A small model is not every model.

```bash
export AGENT_BENCH_DIR=/some/folder
node bench/agents/setup.mjs jods-seven jods-seven-h svelte
node bench/agents/least/run.mjs --plan round-7.json --model <model> --effort <effort>
node bench/agents/least/run.mjs --plan round-7.json --score
```
