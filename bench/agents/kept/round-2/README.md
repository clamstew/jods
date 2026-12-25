# The apps of round 2

The 160 apps as their builders left them, without `node_modules`. They are kept so that they can be scored again when a test turns out to be wrong. This branch is only for keeping them: do not merge it.

- `results/<id>/app`: one app
- `runs.json`: version, task, order and times of each run, the tokens of its builder, and its score by the test as it was before the first run
- Not here: the logs of the builders. They name the model

To score them again:

1. Run `setup.mjs --round 2` as in [the plan](../../rounds/2.md)
2. Copy `runs.json` and `results/` into its `AGENT_BENCH_DIR`
3. `node bench/agents/rescore.mjs $AGENT_BENCH_DIR again.json expenses pocket prices sketch`

`rescore.mjs` skips runs without a score in `runs.json`.

27 builders left something changed in `node_modules` (`modulesChanged`). The copies here do not have it.

**Do not run `npm install` in them:** every `package.json` says jods 4.8.0, also for `jods-after`. Those builders had 4.9.0 in `node_modules`, all 80 of them the files of the package that the plan names. `rescore.mjs` takes the right one.
