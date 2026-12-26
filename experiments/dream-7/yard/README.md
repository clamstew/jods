# The yardstick for 7.0 ideas

Everybody builds the same things with their idea, and one script measures them. Paths below start at `D=/tmp/claude-0/s/136392346579/scratchpad/dream`.

## What you build, in `$D/protos/<your name>/`

- `yard.json`: `{ "name": "...", "alias": { "x": "./lib/index.ts", "x/html": "./lib/html.ts" }, "plugin": "./plugin.mjs", "jsx": "preact" }`. Only `name` is needed. `plugin` is an esbuild plugin (default export: a function that returns it)
- `lib/`: your library
- `apps/counter/`, `apps/packing/`, `apps/orders/`, `apps/timers/`: `main.ts` (or `.js`, `.tsx`) and other files. `index.html` is optional, the default has `<div id="app"></div>` and loads `main`
- `apps/rows/main.*`: sets `window.app` with set, edit, tenth, select, swap, remove, add, reverse. See `protos/base-jods/apps/rows/main.js`. The page is drawn at the latest in a microtask after the call
- `REPORT.md`

The tasks are `$D/main/bench/agents/tasks/<app>/TASK.md`, and orders has `files/API.md`. The hidden tests are `$D/main/bench/agents/tests/<app>.spec.js` (you may read them, you are not a blind builder). `counter` is a number with a minus and a plus button.

## How you measure

    node $D/yard/yard.mjs $D/protos/<name> apps        # tests, lines, tokens, bytes. 20 seconds
    node $D/yard/yard.mjs $D/protos/<name> rows 9      # the table with 1,000 rows, with Preact and jods main in the same run. 2 minutes

Browsers wait for each other. Speed measurements: `flock $D/yard/browser.lock <command>`. Tests and checks where time does not matter: `flock $D/yard/tests.lock <command>`. The machine has 4 cores for 8 agents.

## What there is today

All pass 51 of 51 hidden tests.

| Three apps together | Lines | Tokens | JavaScript, gzip |
| --- | ---: | ---: | ---: |
| jods 5.0.5 (`protos/base-jods`) | 441 | 4,824 | 35,577 B |
| Preact with signals (`protos/base-preact`) | 502 | 4,998 | 29,023 B |
| lit-html with plain objects (`protos/base-lit-html`) | 463 | 4,813 | 16,011 B |

| 1,000 rows, ms | create | edit | tenth | select | swap | reverse | remove | add | memory kB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jods | 29.0 | 3.1 | 12.7 | 1.1 | 3.7 | 30.9 | 4.0 | 47.4 | 826 |
| Preact, without signals | 29.4 | 3.4 | 12.5 | 2.1 | 4.0 | 30.0 | 4.0 | 41.9 | 1306 |
| lit-html, everything drawn again | 30.2 | 2.1 | 11.2 | 1.2 | 3.4 | 27.6 | 4.1 | 44.8 | 808 |

**So the bar is lit-html with plain objects**: nearly as few lines as jods, less than half of the JavaScript, and as fast. An idea is only better if it beats that, not only jods.

Agents that did not know the tests wrote these apps with 186 lines on average with jods, Svelte 206, Vue 214, Solid 235, Angular 243, Preact 262. Svelte and Vue agents needed less than half of the tokens to get there.

## Rules

1. **Be bold.** The API, proxies, classes, templates and names may all go. Only the heart stays: people change plain data directly (`counter.count++`), and the page follows. If your idea needs to break even that, say so and show what it buys
2. **Be honest.** Write down before you build what result would prove your idea wrong. A failed idea with a clear reason is a good result. Do not tune the apps to win: write them as you would show them to a beginner, with the same features and the same care (formatting like Prettier, 100 columns, readable names, types where an app would have them)
3. **No code moved out of sight.** Library code that only serves these three apps counts as app code. A helper that is in the library must be useful for most apps
4. **Name what is missing** in your library: errors for wrong calls, nested data, undo in odd cases, SSR, focus, two tabs. Say what it would cost
5. **Data comes first.** An idea that loses what someone typed or saved is out, however small it is
6. Do not write to GitHub, do not push, do not touch other folders than yours (`$D/protos/<name>`). Do not stop processes that you did not start. Keep files under 50 MB: the disk is nearly full. No installs with npm except into `/tmp/yard-<name>`, and only if you need a package
7. No text of yours may carry private things: nothing from private repositories

## `REPORT.md`, at most 120 lines, plain and simple English

1. The idea in two sentences, and what an app looks like (one short real example)
2. What would have proved it wrong, written before you built
3. The numbers from `yard.mjs`, next to the three of today
4. What got better, and why. What got worse
5. What is missing, and an honest guess of its cost in bytes
6. What we should take from it: into 6.x now, into 7.0, or never. One line each
7. The three strongest arguments against your own idea
8. What you did not check
