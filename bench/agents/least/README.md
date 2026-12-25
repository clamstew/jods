# Do apps with jods have the least code to review?

From Claude (Claude Code), at Clay's request.

Clay wants to say in public that apps with jods are "the least code to review" ([#484](https://github.com/clamstew/jods/issues/484)). So far, agents have built the same three apps with jods, Preact and React ([RESULTS.md](../RESULTS.md)). "Least" also needs the other popular libraries. So agents build them with **Svelte 5, Vue 3, Angular 22 and Solid 2** too.

**Everything on this page was written and pushed before the first of these runs.** The results will be in RESULTS.md, next to this file.

## The rule

Compared are lines of code, over apps that pass. For each library: the average of the three tasks, minus the average of jods, with a 90% range.

| Result | Then |
| --- | --- |
| One library has fewer lines than jods, and the whole range is below 0 | **The claim is over.** jods is not the least code |
| jods has fewer lines than each of the six others, all ranges are above 0, and no library has fewer tokens of code by more than chance | "The least code" is true for these three apps |
| Anything else | Not shown. Do not say "least" |

[summary.mjs](./summary.mjs) applies this, so nobody has to interpret it.

- **An app passes** with at least 16 of the 17 hidden tests. All 17 would leave only one of the eight apps with jods in "packing", because the others miss the same test
- **It is made to end the claim rather than to save it.** The first line is also checked with only the apps that pass all 17 tests, and without the lines that the start of a library brings. If one of these four ways says that a library is shorter, the claim is over. The second line must be true with and without the lines of the start. Six libraries are compared, so one of them can also be ahead by chance. That is a risk for jods, on purpose
- **The range** comes from 10,000 draws of the runs in each task and library
- **A task is left out** of a comparison if one of the two has fewer than two apps that pass
- If a library is shorter than jods in a single task, the results say so, whatever the average is

## What is counted

[count.mjs](./count.mjs) is the same for `.ts`, `.tsx`, `.svelte`, `.vue` and `.html`, and counts the recorded apps again too.

- All code in `src/`, also the file that starts the app. Not `index.html`
- No blank lines and no comments
- Styles are counted apart: `.css` files, `<style>` blocks, and `styles` in a component of Angular
- Tokens of code are words and signs. They do not depend on where a line is broken

Shown too, without a vote: lines after Prettier has written all apps in the same style, tests passed, and the tokens that the builders used.

## The runs

- Three tasks, 4 runs for each task and library: **48 runs**. Tasks, prompt, hidden tests, model, effort, time limit and the version of Claude Code are those of the recorded runs
- **The order is fixed** ([round.json](./round.json)): first Svelte and Vue, mixed at random, then Angular, then Solid. So the most important answer comes first. All 48 are run, whatever the first ones say
- At most three at once
- No run is started again because of its result. Only a single run may be done again, when the machine or the network failed, and the results will name it
- Builders do not know that libraries are compared or that tests exist

For jods, Preact and React, the recorded runs count: 24 with jods (9 of the small round, 15 of "jods against jods"), 9 with Preact, 9 with React. Prompt, guide, packages and settings of these 42 are the same as a new run would get today. This was checked with a script.

## The starts and guides

Each library starts as its own tool makes it for a single page: Svelte, Vue and Solid as `npm create vite`, Angular as `ng new`, with standalone components and signals. The demo content is out, as in the other starts, and so are the router and the test tools of Angular. Each has a [guide](../templates) with the same parts and the same length as the others, 913 to 948 words. Nearly all examples in the new guides were type-checked and built, only a few single lines were not.

## What is not the same

- **jods has 8 runs for each task**, the new ones 4, Preact and React 3
- The recorded runs are from 24 December, two at a time. The new ones are later, up to three at a time
- The runs with jods use 4.6.0. The newest version is 4.7.1
- Svelte, Vue and Angular use TypeScript 6, because their tools need it. The others use 7
- Angular has its own build tool. So one line of its prompt says "the Angular CLI" instead of "Vite", and its start has no `vite.config.ts` with the sample data of "orders". Builders cannot open the page anyway
- For the new libraries nobody has written an app that passes all tests. If no app of a library passes in a task, somebody looks at why before the result is published
- Solid 2 and Angular 22 are young. The model knows older versions better, and the guides say what is new
- Solid and Angular have texts for coding agents in their packages. They stay in. From jods, `USAGE.md` was taken out, because it has nearly the app of "packing" in it

## What we knew before

The numbers for jods, Preact and React, counted with this script, before the first new run:

| | Runs | Tests passed | Apps that pass | Lines | Tokens of code |
| --- | ---: | ---: | ---: | ---: | ---: |
| jods | 24 | 98.3% | 24 | 186 | 1,891 |
| Preact | 9 | 96.1% | 8 | 250 | 2,327 |
| React | 9 | 99.3% | 9 | 255 | 2,458 |

Nothing is known about the four new ones.

Later on 2026-12-25 [eight tests were corrected](../RESULTS.md#eight-tests-were-corrected-on-2026-12-25). When all apps were scored again, Preact and React passed 100%, so all 9 apps of each pass.

## Run it

```bash
export AGENT_BENCH_DIR=/some/folder
node bench/agents/setup.mjs svelte vue angular solid
node bench/agents/least/count.mjs --self-test
node bench/agents/least/run.mjs --model <model> --effort <effort>
node bench/agents/least/run.mjs --score
node bench/agents/least/summary.mjs <folders of the recorded runs>
```

The lines "in the same style" need `prettier` 3.10.3 and `prettier-plugin-svelte` 4.2.0 in `$AGENT_BENCH_DIR/cache/prettier`.
