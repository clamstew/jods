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

## Results

20 builders on 2027-01-02, 14:26 to 14:36 UTC. All ended by themselves, and **all 340 tests pass**. All numbers: [runs-9.json](./runs-9.json).

All three tasks, the average of them, 4 builders for each task:

| | Tests | Tokens of the builder | Written by it | Lines | Tokens of code | JS, gzip |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `jods-one` | 204 of 204 | 266,366 | 20,907 | 112 | 1,434 | 14.9 kB |
| jods 7.0.0 (round 7) | 203 of 204 | 430,332 | 25,589 | 177 | 1,874 | 13.6 kB |
| Svelte (round 7) | 204 of 204 | 165,860 | 23,033 | 210 | 1,960 | 18.1 kB |

Only "packing" and "timers":

| | Tests | Tokens of the builder | Written by it | Lines | Tokens of code | JS, gzip |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `jods-one` | 136 of 136 | 252,604 | 17,996 | 85 | 1,169 | 16.9 kB |
| `jods-eight` | 136 of 136 | 310,665 | 19,280 | 109 | 1,295 | 16.9 kB |
| jods 7.0.0 (round 7) | 135 of 136 | 529,199 | 25,984 | 152 | 1,661 | 15.9 kB |
| `jods-told` (round 8) | 135 of 136 | 318,822 | 24,728 | 153 | 1,761 | 16.0 kB |

**The lines drawn before**

1. **One page: just missed.** 19% fewer tokens than with many files, the line was 20%, and the range (35% fewer to 2% more) has room for nothing at all. It is not shown that the one page saves tokens. Builders looked things up 3.8 times instead of 8.3
2. **`listOf()` and the undo step: reached.** 41% fewer tokens than 7.0.0 (24 to 54%) where the line was 25%, and 28% fewer lines (22 to 34%) where it was 15%. But `jods-told` needs as few tokens (the difference is 3%, and can be chance): **the tokens are saved by the answer to the question, in the library or in the text.** What only the library gives is less code: 26% fewer tokens of code than `jods-told`
3. **Level with Svelte: missed.** 1.61 times the tokens (1.42 to 1.81), the line was 1.2. In round 7 it was 2.59 times

**What nobody drew a line for**, so take it as a hint:

- An app with `jods-one` has 47% fewer lines than one with Svelte, and 27% fewer tokens of code. Lines flatter jods, as templates have long ones. Tokens are the fair number
- A builder costs 1.97 US cents with `jods-one`, 1.88 with Svelte (1.05 times, range 0.98 to 1.12), and 2.53 with 7.0.0. Most tokens are the same text, read again in each round, and that is cheap
- It is the rounds: 9.2 with `jods-one`, 6.4 with Svelte. Who knows Svelte looks nothing up
- All 20 apps use `listOf()`, and none of them makes an id or catches an error of the storage by hand. Of the four "orders", three ask with `ask()` for both, the products and the stock. One wrote the repeated question about the stock by hand

**What it costs:** pages with these parts are 6% bigger than with 7.0.0, and "orders" is 1.9 kB bigger, for `ask()` and `action()`.

**How far this goes:** three small tasks, one model, four builders for each cell, and rounds 7 and 9 did not run mixed, only on the same day. The parts were made after seeing what was written by hand in just these tasks. Other tasks can have less to gain.
