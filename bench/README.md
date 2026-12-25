# jods benchmarks

These files compare jods with Valtio, Zustand, Preact, Preact signals, Lit and code written by hand, and with older versions of itself. The results are on the [Benchmarks](../docs/docs/benchmarks.md) page.

```bash
node bench/run.mjs      # 7 rounds, about 10 minutes, writes bench/results.json
node bench/run.mjs 15   # about 20 minutes, for the numbers on the page
node bench/run.mjs 1    # one round, to try it
node bench/run.mjs 21 --next   # only the page: this repository's own build (run `pnpm build` first), next to jods 4.9.1 and Preact with signals. Writes bench/next.json
node bench/listeners.mjs .     # how long one write takes with 1,000 rows, in this build
```

- Everything comes from npm, so it is what people install. The packages go into a temporary folder, not into this repository.
- [`store.mjs`](./store.mjs) measures the store in Node, each library in its own process. It stops if a library does not call its subscribers as often as the test needs.
- [`page/`](./page) draws a table of 1,000 rows in Chrome and changes it. After each change it checks that the page is right. Without Google Chrome, set `CHROME` to the path of a Chromium.
- [`first-change.mjs`](./first-change.mjs) measures the first change on a page that was just opened, when the browser has not run that code yet. `node bench/first-change.mjs 21` takes about 4 minutes and writes [`first-change.json`](./first-change.json). "jods, again" is the same code as "jods": a difference as small as between these two says nothing.
- Let the machine do nothing else. Each round uses another order, and the results show the middle value with the lowest and highest.

`pnpm bench:runtime` measures the source you are working on instead of a release. It is quicker, and good for a comparison before and after a change.

Sizes: `node scripts/sizes/write.mjs` measures them, writes [`sizes.json`](./sizes.json) and updates the docs.

## Do agents write better apps with jods?

[`agents/`](./agents) has three app tasks, hidden tests, and the same start for jods, Preact, React and lit-html. The rules that would prove us wrong are written there before any run.
