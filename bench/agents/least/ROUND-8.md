# Do agents need fewer tokens when nothing is left to ask?

Part of [#773](https://github.com/clamstew/jods/issues/773). Written on 2027-01-02, after [round 7](./ROUND-7.md) and before the first run of this one.

**What round 7 has shown.** Builders with jods 7.0 pass all tests, and their apps are 16% shorter than with Svelte. But they use 2.6 times as many tokens. They do not write more: they look things up. 12 of 24 searched the compiled code of jods, all of them in "packing" and "timers". All 12 wanted to know the first of these, and 6 also the second. Two with `h` also read how lists are moved:

1. What does `persist()` do with damaged data?
2. How does renaming become one undo step, however long somebody types?

All eight apps of "packing" then have 15 to 30 lines for these two: a function that checks each saved row, and work on focus and blur.

**What is tried here**

- `jods-eight`: jods with two changes, on the branch `claude/eight`.
  - `listOf({ name: "", packed: false })` is a list that knows its rows. Each row is whole and has an id, no matter if it comes from the app, from the storage or from another tab. So nothing has to be checked
  - What somebody types into a field is one undo step until they leave the field. Before, a pause of a second ended it
- `jods-told`: jods 7.0.0 with the same code. Only the types and the guide answer the two questions. So we see if the text alone would do

**The runs.** `jods-eight` in all three tasks, `jods-told` in "packing" and "timers" ("orders" saves nothing and has no undo), 4 runs each: **20 builders**, in four mixed blocks ([round-8.json](./round-8.json)). All else is as in round 7, from the same day: model, effort, prompt, tasks, tests. The guides have 1,029 and 990 words, a little more than before. Every example in the new one ran in a browser.

**The lines, drawn before**

- `jods-eight` **helps** if its builders use at least 25% fewer tokens than `jods-seven` in "packing" and "timers" together, its apps have at least 15% fewer lines, and it passes at most 1 point fewer tests
- It is **level with Svelte** if it uses at most 1.2 times the tokens over all three tasks
- The text alone **helps** if `jods-told` uses at least 15% fewer tokens than `jods-seven` in the two tasks. Then it is worth doing in 7.x, whatever happens to 8.0

**What speaks against it:** the two changes were made for what these tasks ask for. Whoever reads the result should know that. Other tasks have to follow before anybody claims something.

## Results

20 builders on 2027-01-02, 13:58 to 14:13 UTC, all ended by themselves. All numbers: [runs-8.json](./runs-8.json).

"packing" and "timers", the average of both, 4 builders for each:

| | Tests | Tokens of the builder | Lines | Tokens of code | JS, gzip |
| --- | ---: | ---: | ---: | ---: | ---: |
| jods 7.0.0 (round 7) | 135 of 136 | 529,199 | 152 | 1,661 | 15.9 kB |
| `jods-told`: the same code, two answers in the text | 135 of 136 | 318,822 | 153 | 1,761 | 16.0 kB |
| `jods-eight`: `listOf()`, and one undo step for a visit | 136 of 136 | 450,904 | 117 | 1,362 | 15.3 kB |
| Svelte (round 7) | 136 of 136 | 169,886 | 189 | 1,747 | 17.9 kB |

**1. The text alone helps: 40% fewer tokens** (90% range 24 to 51%), with the same code. Nobody had to search the compiled code for what `persist()` does with damaged data. So these sentences are worth having in 7.x, in the types and in the guide:

- at `persist()`: "Nothing has to be caught. Damaged data is skipped, and the page begins with the first values. What was saved with another shape is taken as it is: look whether a list is a list. When the device is full or does not allow it, all goes on without saving."
- at `history()`: "To make one step of all that is typed until a field is left: keep it in a store of its own while it is typed, and write it on `blur`."

**2. `jods-eight` writes less, but the question about tokens is not answered.** Its apps have 23% fewer lines than those with 7.0 (10 to 34%), and every test passed. But it used only 15% fewer tokens, where the line was 25%, and the range has room for none at all. The reason is a mistake of this round: the guide said "jods 8.0", and the package it came with said 7.0.0. Builders saw that ("the GUIDE may be out of date"), and read all types and some of the compiled code to find out what is true. And `AGENTS.d.ts` still had the old rule for undo. [Round 9](./ROUND-9.md) repeats it with one version everywhere.

That is a result too: **a guide that does not fit the package costs more than no answer at all.**

**3. Level with Svelte? No**, 2.6 times the tokens over the three tasks.

The one test that failed, with `jods-told`, is the same as in round 7: a name that is written only on `change` is lost when another tab changes the list meanwhile.
