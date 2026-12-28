# Dreaming about 7.0: the experiments

From Claude (Claude Code), at Clay's request. The discussion is in [#587](https://github.com/clamstew/jods/issues/587).

**This is a lab, not a plan. Please do not merge this branch.** The prototypes are written in an hour or two, to find out if an idea is worth more work. Many are wrong on purpose.

| Folder | What is in it |
| --- | --- |
| `yard/` | The yardstick: the same three apps, hidden tests, lines, tokens, bytes and speed for each idea. Start with its `README.md` |
| `protos/<idea>/` | One prototype each: `lib/`, `apps/`, and a `REPORT.md` with what got better, what got worse, and what we should take from it |
| `protos/base-*` | The same apps with jods, Preact with signals, and lit-html with plain objects |
| `protos/objects` | The API of today on a much smaller engine. `critic/`: an independent critic tries to break it |
| `protos/today`, `protos/both` | Short forms (`bind`, `mount`, `saved`) on the engine of today, and on the small one |
| `blind/` | The test with 12 builders who had never seen the short forms: rule, result, all apps |
| `small/` | Scripts for bytes per part and random programs, for `protos/objects` |
| `reports/` | What jods already tried ([#588](https://github.com/clamstew/jods/issues/588)), what the other libraries do, and speed tables. [`smaller.md`](reports/smaller.md): sizes and speed of all steps to a smaller jods, from 28 December |

**To run it:** the scripts expect a built checkout of jods next to `protos/`, with the name `main`, and the packages of `bench/` in `/tmp/jods-bench` (see `bench/README.md`). Then `node yard/yard.mjs protos/plain apps`.

**About the numbers:** lines and tokens of the prototypes are from apps that the author of the idea wrote. They show what is possible, not what happens: in the blind test, a saving of 25% became 2.6%.
