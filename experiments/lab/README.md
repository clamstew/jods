# The lab: many small experiments for a next major version

Nothing here is meant to be merged. Results are in [RESULTS.md](./RESULTS.md).

```bash
node lab.mjs size  <variant,...>   # gzip of the minified benchmark table with the library in it
node lab.mjs check <variant,...>   # 250 random programs against plain objects, in Chrome: page, data, kept row nodes
node lab.mjs time  <variant,...> [edit,select]   # script time of 1,000 rows, variants in turns; takes the shared lock itself
```

`jods46` is the published 4.6.0: set `NPM_JODS` to the `dist` folder of the unpacked package. `check/final.mjs` compares it with this branch.

Baselines for `size` and `time`: `jods` (this branch's `src`), `preact`, `preact-memo`, `preact-signals`, `lit`, `hand`, `jods-row-elements`.
It needs esbuild, preact, lit and playwright-core in `/tmp/jods-bench` (made by `node bench/run.mjs`), or in `$LAB_MODULES`.

## Add a variant

1. Make `v/<name>/lib.js`. It exports `store(object)`, `html` (tagged template) and `mount(root, render)`: draw `render()` into `root`, and draw again within a few microtasks after a change.
2. If your idea needs another way of writing the app, put your own `table.js` and `board.js` next to it. Start from `apps/`, keep what they show and do. `board.run(op)` gets plain mutations such as `(s) => { s.rows.push(x) }`: for data that is not written directly, give `op` a draft or a copy.
3. `v/<name>/MOON.md`, 10 lines: the idea, the result, what is missing.
4. Optional: `v/<name>/src` (a changed copy of jods' `src`), `plugin.mjs` (an esbuild plugin, for compile steps), `mangle` (a pattern for private property names, for example `^_`).

A variant that is not `correct` is out, however fast. Say what is missing: a sketch without the hard parts is always small.
Size without `mangle` is what counts against Preact and Lit only if they are measured the same way; both ship mangled code.
