# compiler: an optional build plugin for jods

## 1. The idea

The app is written as today and runs without a build. If there is a build, a plugin reads the whole app with the parser and the types of TypeScript, takes away what the browser then does not need (the template parser, the Proxy, unused parts of the runtime), and turns typical mistakes into errors with file and line.

```ts
html`<button @click=${() => counter.count--}>-</button> <b>${counter.count}</b>`          // you write this, and it runs as it is
html("<button @click>-</button> <b><!></b>", () => $t(counter.count--), counter.count)   // templates: false parser; state: $t says "changed"
```

`main.ts:112:49 not-called: This is a function, not its result, so it is always true. Write canSend()`

It is an esbuild plugin of 963 lines (`plugin/`). Vite needs the same two hooks (resolve and load); I did not build that. What it writes: `node show.mjs apps/orders/main.ts`.

## 2. What would prove it wrong (written 2026-12-26, before any code)

1. **Templates.** Wrong if the plugin saves less than 1.5 kB of the 3.6 kB in each app, or if an app with 100 templates is bigger with it than without it. No speed win larger than the noise means: only for size.
2. **State.** Wrong if fewer than half of the correct apps in this repository can drop the Proxy safely, or if random programs show one single page that differs from the page with the Proxy.
3. **Checks.** Wrong if it finds fewer than 4 more of the 12 mistakes than `tsc --strict`, or gives more than 1 false alarm on the correct apps.
4. **The whole.** Wrong as a reason for bytes if the three apps stay above lit-html with plain objects (16,011 B).

**Result: 1 wrong (1.05 kB, not 1.5). 2 wrong by the letter (12 of 15 apps, but pages differ in one kind of case, see 4). 3 right, by far. 4 wrong (20,180 B).**

## 3. Numbers

Same source for all rows: 441 lines, 4,824 tokens. All 51 of 51 hidden tests, each way.

| gzip, B | counter | packing | orders | timers | three apps |
| --- | ---: | ---: | ---: | ---: | ---: |
| jods 5.0.5, no plugin | 8,543 | 14,155 | 10,451 | 10,971 | 35,577 |
| + templates as strings | 7,412 | 13,135 | 9,400 | 9,914 | 32,449 |
| + templates as code | 5,843 | 12,857 | 9,400 | 9,637 | 31,894 |
| + state (templates as strings) | 3,547 | 9,427 | 5,452 | 6,000 | 20,879 |
| **+ state (templates as code)** | **1,877** | **9,093** | **5,395** | **5,692** | **20,180** |
| Preact with signals | | | | | 29,023 |
| lit-html with plain objects | | 5,103 | 5,690 | 5,218 | 16,011 |

| 1,000 rows, ms (same run, 7 rounds) | create | edit | tenth | select | swap | reverse | remove | add | kB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| templates as strings, state | 81.2 | 5.7 | 37.1 | 0.7 | 9.9 | 77.0 | 10.8 | 138.8 | 489 |
| jods main | 126.1 | 10.2 | 46.3 | 2.1 | 10.9 | 117.4 | 13.8 | 149.2 | 826 |
| Preact | 108.5 | 12.1 | 56.6 | 5.0 | 12.2 | 120.2 | 13.6 | 163.4 | 1,306 |

The machine was very busy: jods took 4 times as long as in the yard's table. Only compare inside of this table. **Not measured: the speed of templates alone, and of templates as code** (the queue was too long). To do it: `node yard.mjs protos/compiler/variants/<templates|code|code-state> rows 9`. So the gain above is not split between the two steps.

**Where is the crossover?** Apps made by script (`scale.mjs`), three to five templates in each component, gzip:

| Templates | no plugin | strings | code | state + strings | state + code |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 11 | 9,735 | 8,665 | 8,445 | 4,487 | 4,240 |
| 101 | 13,660 | 12,555 | 13,709 | 8,387 | 9,460 |
| 300 | 21,289 | 20,332 | 24,204 | 16,116 | 19,891 |
| 602 | 33,285 | 32,570 | 41,063 | 28,492 | 36,796 |
| each more | 39.6 | 40.2 | 54.9 | 40.4 | 54.8 |

- Code for each template (Svelte, Solid) beats strings only below about 30 templates, and is **bigger than no plugin at all from about 100**.
- Templates as strings have no crossover in practice: 0.6 B more for each template, so the gain would be gone near 1,500.

**Mistakes found** (`try-mistakes.mjs`, `at-run.mjs`):

| | plugin | `tsc --strict` | `jods-mcp` check | console, in development |
| --- | ---: | ---: | ---: | ---: |
| 12 typical ones, chosen before the checker | **12** | 1 | 2 | 1 |
| 12 others, written after it, checker not changed | **8** | 1 | 3 | 1 |
| 17 of `bench/agents/broken.mjs`, mostly wrong logic | 1 | 0 | 1 | |

The first number is 11 as first run; `remove()` came after a fix. After the second set I added three rules: 11 of 12. False alarms: 0 on 15 correct apps, but the first run had 4 there (`sketch`, fixed), and 2 in 14 example files that I had not used (fixed).

**Is it correct without the Proxy?** 12 of 15 different apps drop it (`corpus.mjs` lists 18, three of them twice). Seven other apps with hidden tests (`more.mjs`): 83 of 83 pass each way, and the four without the Proxy go from 9,960-11,956 B to 5,161-7,227 B. 440 random apps with 24,797 steps, 100 of them as JavaScript: no page differs, but for the case below (50 times). The first 240 ran before the last fix. 53 programs that try to change a store behind its back: 45 shown right, 6 keep the Proxy, 2 differ (below).

## 4. What got better, what got worse

Better:
- **State is where the bytes are**: -11.6 kB in three apps. Not the Proxy itself, but all it needs: the log of reads, dependencies, element tracking, computed values. Without them "something changed, draw everything" is less than 0.5 kB before gzip.
- The parser is only about 0.6 kB for each app. The rest of the 3.6 kB of `jods/html` updates lists and values, and every way needs it.
- **Unused parts go**: the plugin sees that no template has `svg`, `?name` or keys, and esbuild drops that code: 0.4 kB for each app with the Proxy, 0.8 kB without. No runtime can do this alone.
- Typed text that the app never stored survives more often: the compiled page touches a field only if the drawing shows something new.

Worse:
- **Each write draws every component** (`many.mjs`: the packing list with 1,000 rows, in Chrome). Tick a row: 5.3 ms with the Proxy, 8.2 without. Type in the field of one row: 1.2 ms and 5.6. Harmless here, but it grows with the page, and the read log does not. In jsdom, where the browser's own work does not hide it, typing is 0.25 ms and 29.
- Pages differ from the Proxy, mostly in one kind of case: text typed into a field, that the app did not store, and a write that shows nothing. The Proxy page puts the old text back, the compiled page keeps it. So a mistake can hide in the build and show only without it. In 2 programs of 53 the compiled page shows a change that the Proxy misses (`const r = {}; list.push(r); r.name = "x"`). The check finds that one.
- All or nothing: one `subscribe()`, one package that may hold a store, and the whole app is back at 9 kB. Someone adds a line and the page grows by 4 kB. The plugin says why, but it is a trap.
- **The types must be true.** My first version trusted them. In `rows/main.js`, `store({ rows: [] })` is `never[]` for TypeScript, so `rows.find(...).label += "!"` was left alone and the page stayed old. The 1,000 rows showed it, not my 240 random apps, which all had types. Now a `.js` file or a type error means: trust no type.
- The build needs the whole program of TypeScript: about 1 to 1.5 s for these small apps on the busy machine, half of it to read the types of the browser.

## 5. What is missing

- Vite with its dev server (the plugin must read again what changed): no bytes in the page, about 150 lines. Hydration and `onrender()`: today they keep the Proxy. Perhaps 300 B.
- Updates of single holes without `render()`: not built. A write would have to know its readers again, which is what was just removed.
- `jods/persist`, `subscribe()` and Redux DevTools keep the Proxy. Errors for wrong calls when it runs: the compiled runtime has none, the check is in their place. Undo and two tabs are the same source as today, compiled; focus and moved rows pass the hidden tests.

**A shorter source that still runs without a build?** The shortest legal JavaScript that I found works (`short/`, 4 checks in jsdom, the last one shows the limit):

```ts
let count = 0;
component("x-app", () => html`<button @click=${() => count++}>${count}</button> <input ::value=${[form, "name"]} />`);
```

- `let count = 0` runs without a build only if every handler of a template draws the page again. After a timer it stays old: 9 is not shown. A compiler could add that call, but then **the same source shows different pages with and without a build**. That is the promise we wanted to keep. So no: `$state(0)` is short because Svelte cannot run without its compiler.
- `::value=${[form, "name"]}` needs no compiler. It saves 123 of 4,824 tokens (2.5%), 7 fields. All of it together: 133. The compiler does not make the source shorter; the checks could make the *documentation* shorter.

## 6. What to take

- **6.x now:** the checker, as `npx jods-check` and in `jods-mcp`, without any compiler: 294 lines, and the parts of the plugin that read templates and find stores.
- **6.x now:** "a drawing that shows nothing new does not touch what someone typed". A small change in `jods/html`.
- **6.x or 7.0:** flags for unused parts of `jods/html` (`HAS.svg`...), as `define` values of any bundler, and templates as strings: -1 kB, low risk, no crossover.
- **7.0, but not with a compiler:** no read log. What made the state small is "draw everything after a change", not the compile step. Look at `protos/plain` for that without a build.
- **Never:** templates as code (loses from 30 templates on). Compiled state as a second way of the same library: two truths.

## 7. Three arguments against it

1. The bar is 16,011 B without any build. With a compiler of 960 lines, TypeScript in the build and two runtimes to keep equal, jods is at 20,180.
2. An agent tests one page and ships another one. "It works without the build" stops being a proof.
3. The best part (checks) does not need a build, and the second best (draw everything) does not need a compiler.

## 8. Not checked

Real apps by other people (the 15 were written by agents, for our tasks). Vite. Safari and Firefox. Memory in long sessions. Apps with packages that take stores. If agents really make fewer mistakes with the checks: that needs blind builders. Speed on a quiet machine, and of templates alone.
