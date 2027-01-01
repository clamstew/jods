# The fifth round of reviews, January 1

The programs behind the part "Fifth round" of https://github.com/clamstew/jods/issues/707, as their authors left them, without the many short attempts. Some have paths of the machine they were written on: put your own folder in. `store/` and `sharing/` take the build from `DIST=<folder with dist>`. The repairs are on `claude/seven`, with tests in `src/__tests__/review/`.

- `shop/`: a back office for a small shop, in `app/`, built from the docs alone. `server3.mjs` serves it, `driver3.mjs <seed> <steps> live <people>` lets people use it at random in Chromium
- `drawing/`: templates. `run1.mjs` to `run8.mjs <first> <how many> <steps>` draw random values, next to lit or to new elements. `c*.js` is what runs in the page. `build.mjs` puts both together
- `store/`: `ops.mjs` makes random turns. `p1.mjs` and `p4.mjs <seeds> <steps> <first>`: the store next to a plain model. `p3.mjs`: `json()`. `h1.mjs`, `h2.mjs`, `p5.mjs`: undo, next to complete copies. `react4.mjs`, `preact1.mjs`: `useJods()`. `diff-compare.mjs <old dist> <new dist>`: does `jods/diff` still give the same?
- `sharing/`: `world.mjs` is a small world in one process: devices with a storage, tabs, a network and a server with a file, with a clock that can be wrong. `sim1.mjs <from> <to>` runs `jods/live` in it, `sim3.mjs` the tabs of `jods/persist`, and `small.mjs` looks for the smallest world that is wrong
- `one-row/`: one row in two stores, and both hear of it (branch `claude/seven-one-node`, **not taken**). `two-servers.mjs` and `pingpong.mjs` show why: two shared stores answer each other without end. `repairs.diff` is what the reviewer repaired on the way, for who wants to try again

`../compare/others/translate.mjs` is from the same day: what happens in each library when the browser translates the page.
