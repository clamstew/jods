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
