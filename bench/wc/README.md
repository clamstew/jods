# The same two apps in eight Web Components libraries: how fast?

Not meant to be merged: size and lines are in #686, runtime is in #688. This branch is here for what they may want to take.

```sh
node bench/wc/run.mjs 15              # test, sizes, lines, then 15 rounds
node bench/wc/run.mjs 0               # without rounds
node bench/wc/run.mjs 15 --jods 6.1.0 # another version from npm, or a folder that has dist/ in it
```

- **Test first.** `test()` in `run.mjs` goes through the todo app in a browser. Only what passes is measured.
- **The clock** is the time the main thread is busy (`TaskDuration` in Chrome's `Performance.getMetrics`): scripts, styles, layout and painting. Waiting for the next frame does not count. What an empty change takes is taken off.
- **Four changes:** load 1,000 rows, flip all of them, tick one, remove one.
- **jods runs twice.** A difference as small as between these two says nothing.
- **No styles in the page.** They reach light DOM only, so not every library would have the same to paint.
