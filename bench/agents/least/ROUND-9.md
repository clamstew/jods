# Do agents need fewer tokens when there is one page to read?

Part of [#773](https://github.com/clamstew/jods/issues/773). Written on 2027-01-02, after [round 8](./ROUND-8.md) and before the first run of this one.

**What round 8 has shown.** Nobody had to ask what `persist()` and `history()` do. But builders still read 38,000 to 52,000 characters, and with Svelte 16,000. Most of it is the package itself: `package.json` (9,000 characters, the longest of all), `AGENTS.d.ts`, and then one file of types after the other, as `web.d.ts` only points to three more.

**What is tried here**

- `jods-one`: everything comes from `"jods"`, and all there is to read is one page, `jods.d.ts` (about 9,500 characters, with an example for each). `package.json` has 15 lines. Made from the same build by [one.mjs](../../../experiments/eight/one/one.mjs). Pages do not get bigger by it
- `jods-eight`: the same code, as the package is today: an entry and a file of types for each part. In round 8 its guide said 8.0 and its package 7.0.0. Builders saw that, did not trust the guide, and looked up everything. Now both say 8.0.0, and `AGENTS.d.ts` has the new parts too

Both have what a reviewer found in the trial repaired: rows are whole also when a single field was saved, a text that was deleted comes back with undo, and `action()` drops no call.

**The runs.** `jods-one` in all three tasks, `jods-eight` in "packing" and "timers", 4 runs each: **20 builders**, in four mixed blocks ([round-9.json](./round-9.json)). All else is as in rounds 7 and 8, from the same day: model, effort, prompt, tasks, tests.

**The lines, drawn before**

- One page **helps** if `jods-one` uses at least 20% fewer tokens than `jods-eight` in "packing" and "timers" together, and passes at most 1 point fewer tests
- `listOf()` and the undo step **help** if `jods-eight` uses at least 25% fewer tokens than `jods-seven` (round 7) in these two tasks, and its apps have at least 15% fewer lines. That is the line of round 8, which could not be answered there
- jods is **level with Svelte** if `jods-one` uses at most 1.2 times the tokens of Svelte (round 7) over all three tasks

**What speaks against it:** the changes were made for what these tasks ask for, and four builders for each cell are few. And a guide that names the page tells builders where to look, which a real project may not do.
