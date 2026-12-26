# The world at the end of 2026, and the case against jods

Written on 26 December 2026 for the debate "Is jods the best front-end library in the world?"

**The short answer: no, not today, and by our own numbers not close.** But there is one job that nobody else does well.

**How to read this.** Facts have a link. **[S]** means: I could not open that site from here and only read what the search said about it, so check it before you quote it in public. Facts without [S] I read at the source. What I only think is marked **Guess**. Versions and dates are from the npm registry on 26 December. Our own numbers name the file or the issue.

## Part 1: the world

### The most important find: others now measure what we measure

**[agent-framework-benchmark](https://github.com/nolanlawson/agent-framework-benchmark)**, October 2026. The same agent (Opus 5.5) builds the same app 5 times in each of 12 stacks, with hidden tests in a browser. [All results](https://github.com/nolanlawson/agent-framework-benchmark-results/blob/HEAD/20261026/report.md), middle values:

| Stack | Tokens (million) | Cost | Lines | JavaScript sent |
| --- | ---: | ---: | ---: | ---: |
| Nuxt (Vue) | 3.85 | $2.82 | 1,415 | 84 KiB |
| Astro | 4.13 | $2.76 | 1,461 | 0 |
| Hono with htmx | 4.26 | $2.67 | 1,370 | 18 KiB |
| Next.js (React) | 4.99 | $3.14 | 1,539 | 142 KiB |
| **No framework** | 5.00 | $2.98 | 1,492 | 7 KiB |
| Qwik | 5.64 | $3.27 | 1,744 | 40 KiB |
| TanStack Start (React) | 7.07 | $3.54 | 1,697 | 118 KiB |
| SolidStart | 7.13 | $3.79 | 1,630 | 40 KiB |
| React Router | 7.58 | $3.81 | 1,564 | 115 KiB |
| SvelteKit 3 | 8.53 | $4.28 | 1,611 | 36 KiB |
| **Gracile with Lit (Web Components)** | 9.04 | $4.65 | 1,717 | 8 KiB |
| Angular | 9.76 | $4.97 | 2,009 | 93 KiB |

- All 60 apps passed the tests (two with Angular were then not measured further). So with a strong model, "gets it right" no longer separates the stacks on a small app
- **Web Components came 11th of 12.** The agents did not know Gracile and read its source in `node_modules` ([write-up](https://nolanlawson.com/2026/10/28/the-ai-cost-of-javascript-frameworks/) [S]). Our builders did the same with jods
- SvelteKit 3 was four weeks old. The agents read its migration guide in every run [S]. **New costs tokens, even for a famous library**
- [Repeated with two other models](https://github.com/pngwn/agent-framework-benchmark-pi-results): the order by **code size** is nearly the same for all three (0.90 to 0.93). The order by **cost** is not the same for any two. "No framework is cheapest across models". And when an agent added a feature, 36 of 36 runs passed and the judges gave every stack the same grade

**So: a claim about lines can hold for many models. A claim about tokens from one model cannot.**

### What else is known about agents and libraries

| Question | Answer |
| --- | --- |
| Are agents better with React? | In 2025 yes: with [Web-Bench](https://arxiv.org/abs/2505.07473) the best model solved 60% with React, 55% Svelte, 50% Angular, 40% Vue [S]. I found no newer comparison of this kind |
| Do models catch up with a new API? | Yes, after a year or more. Svelte 5 came in October 2024. In [SvelteBench](https://github.com/khromov/svelte-bench/tree/HEAD/benchmarks) GPT-5 solved 83% in October 2025. Opus 4.5 solved all in November, and most top models since February 2026. Nine small tests, so it says little about apps |
| Does a page for agents help? | Weak models a lot, the newest not at all. [Next.js evals](https://github.com/vercel/next-evals-oss/blob/HEAD/agent-results.json), 28 tasks: Sonnet 4.5 went from 36 to 64%. Opus 5.5 and GPT 6.1 have 100% with and without. [Another study](https://arxiv.org/abs/2602.11988) finds no gain and 20% more cost for such files in repositories [S] |
| What helps with an unknown language? | A [study of a new language](https://drops.dagstuhl.de/entities/document/10.4230/LIPIcs.ESEM.2026.44) says: first a short cheat sheet, then search, then agent loops [S]. That fits our `AGENTS.d.ts` |
| Is popular always better? | No. In [a study of six models](https://arxiv.org/html/2509.11132) popularity did not predict well how good the code is [S]. This is good for jods |
| What do agents pick alone? | [Zustand, in about 65% of answers](https://amplifying.ai/research/claude-code-picks) for state [S]. A [newer model](https://amplifying.ai/research/claude-code-picks-fable) picks TanStack Query, and writes its own code more often: 21% instead of 11% [S] |
| Are whole apps right? | Often not. In [JoyFrontBench](https://arxiv.org/abs/2611.14952) agents get 88% of the task points, but only 52% of the apps work as a whole [S] |

### The libraries

Size is the JavaScript of the whole test app above, unless it says something else.

| Library | Newest | What is new, and the strongest idea | Agents | Weakness |
| --- | --- | --- | --- | --- |
| [React](https://registry.npmjs.org/react) | 19.3.1, October. Compiler 1.0 since October 2025 | [View transitions, refs on fragments](https://github.com/facebook/react/blob/main/CHANGELOG.md). The compiler remembers values, so people do not have to | Known best. Next.js writes an `AGENTS.md` and [measures 43 models](https://github.com/vercel/next-evals-oss) | 115 to 142 KiB. [A hole in its server part](https://react2shell.com/) let strangers run code (December 2025, score 10 of 10) [S]. Satisfaction [falls every year](https://2026.stateofjs.com/en-US/libraries/front-end-frameworks/) [S] |
| [Preact](https://registry.npmjs.org/preact) | 11.3.0, December | 11.0 after seven years on version 10. Better hydration, [works with the React compiler](https://github.com/preactjs/preact/releases/tag/11.1.0) [S]. "React in 4 kB" | Writes like React, so models know it | Lives from React's ideas |
| [Svelte 5](https://registry.npmjs.org/svelte) | 5.63.0, Kit 3.7.0 | [SvelteKit 3](https://svelte.dev/blog/sveltekit-3-is-here) [S]. Very short code, a compiler that finds mistakes | [Its own MCP server](https://registry.npmjs.org/@sveltejs/mcp) and [tests](https://github.com/sveltejs/ai) | `await` in components still [experimental](https://svelte.dev/docs/kit/migrating-to-sveltekit-3) [S]. Kit 3 is new to models |
| [Vue](https://registry.npmjs.org/vue) | 3.5.48. 3.6 is still a candidate (rc.21) | [Vapor](https://github.com/vuejs/core/releases/tag/v3.6.0-beta.1): no virtual DOM, for each component [S]. Same major version since 2020 | Fewest tokens above (Nuxt) and in our test | Vapor is called unstable [S] |
| [Solid 2](https://registry.npmjs.org/solid-js) | 2.0.6. 2.0 on 17 November | Waiting for data is part of the signals. **76 error codes, each with a repair for agents** (below) | Best errors for agents of all | Seven old calls gone [S]. Five weeks old |
| [Lit](https://registry.npmjs.org/lit) | 3.3.3, May. No version 4 on npm | Little. Version 3 is three years old, which is also trust | Nothing official for agents | Server rendering still in "labs" |
| [Angular](https://registry.npmjs.org/@angular/core) | 22.3.4 | [Forms on signals are stable](https://stackmaven.io/news/angular-v22-stable/) [S]. **Forms can become [tools for agents in the browser](https://angular.dev/ai/webmcp)**, experimental [S] | MCP server and skills | Most code and most tokens |
| [Alpine](https://registry.npmjs.org/alpinejs) | 3.17.6 | Behaviour in attributes, next to the HTML | I found nothing | Needs a [special build](https://alpinejs.dev/advanced/csp) under strict security rules [S] |
| [htmx](https://registry.npmjs.org/htmx.org) | 2.0.11, and 4.0.2 as "next" | [4.0 uses fetch, streams, and morphs](https://www.infoq.com/news/2026/09/htmx-4-released/) [S]. The server sends HTML | **Cheapest stack above.** Four skill files in the package | No state in the page, needs a server |
| [Datastar](https://github.com/starfederation/datastar/releases) | 1.0.2 [S] | Signals and server events in one file of 12 KiB [S] | I found nothing | Needs a server. Some parts are paid [S] |
| Others | [Qwik](https://registry.npmjs.org/@qwik.dev/core) 2 rc.6, [Marko](https://registry.npmjs.org/marko) 6.6.1, [Ripple](https://registry.npmjs.org/ripple) 0.6.1 | Qwik starts without running code. [Ripple's language](https://github.com/Ripple-TS/ripple) also compiles to React, Preact, Solid and Vue | Little | Few users |

| State and data | Newest | Worth knowing |
| --- | --- | --- |
| [Zustand](https://registry.npmjs.org/zustand), [Jotai](https://registry.npmjs.org/jotai) | 5.1.1, 3.1.1 | Tiny. Zustand's store is 209 B (`benchmarks.md`). Undo from [zundo](https://registry.npmjs.org/zundo) |
| [Valtio](https://registry.npmjs.org/valtio) | 3.0 alpha, and npm gives it to everybody | **The same idea as jods in 964 B** (version 2.3, `benchmarks.md`), and undo from [valtio-history](https://registry.npmjs.org/valtio-history) |
| [MobX 7](https://github.com/mobxjs/mobx/blob/main/packages/mobx/CHANGELOG.md) | 7.1.9, 7.0 in July | Ten years old, still cleaned up. 14 KiB |
| [Legend State](https://registry.npmjs.org/@legendapp/state) | 2.1.15. 3.0 in testing since 2024 | Saving, sync and [undo](https://www.mintlify.com/LegendApp/legend-state/api/helpers/undo-redo) [S], but no stable version 3 |
| [TanStack DB](https://tanstack.com/blog/tanstack-db-1.0-rc1-going-all-in-on-oracles) | 1.0 rc | A million downloads a week. Joins and filters in the page. Tested with models, see below |
| [TinyBase](https://registry.npmjs.org/tinybase) | 10.1.0 | **The closest rival in what it does:** store, saving, sync that merges, 5.3 to 11.7 kB, no dependencies. Data goes in through calls, not plain objects |
| [Yjs](https://registry.npmjs.org/yjs), [Automerge](https://registry.npmjs.org/@automerge/automerge) | 13.6.33, 3.6.0 | The answer when many people edit one text |
| [Zero](https://registry.npmjs.org/@rocicorp/zero) | 1.13.0, 1.0 in March | 1.0 had [no breaking change](https://zero.rocicorp.dev/docs/release-notes/1.0) [S]. That is how a 1.0 builds trust |
| [Electric](https://registry.npmjs.org/@electric-sql/client), [Jazz](https://github.com/garden-co/jazz), [LiveStore](https://registry.npmjs.org/@livestore/livestore) | 1.5, 2.0 beta, 0.5 | Databricks [bought Electric](https://www.techtarget.com/data-technologies/news/366649200/Databricks-Electric-acquisition-adds-embeddable-PostgreSQL) [S]. Jazz has a new API, and its README asks models to forget what they learned |

### Two tools that move into our field

- **Solid's errors.** `diagnostics.json` in the [npm package](https://registry.npmjs.org/solid-js) has 76 codes, each with trigger, repair and link. The first report of each code tells an agent which file in `node_modules` to open. Tools can ask the running page [why something ran and what it cost](https://docs.solidjs.com/guides/ai-tools/) [S]
- **[TanStack Oracles](https://github.com/TanStack/oracles)** (December): random programs, models, and planted faults that check whether the tests notice anything. An early version, made to "find bugs" with an agent in any repository. This is what our `formal/` folder does, as a product

### The browsers

From [web-features 3.51](https://registry.npmjs.org/web-features). "Everywhere" means the newest Chrome, Edge, Firefox and Safari.

- **Everywhere since 2025:** popover, buttons that open a dialog without code, view transitions, `URLPattern`. **Since 2026:** the Navigation API, `@scope`, **separate registries for custom elements** (October), anchor positioning, closing a dialog with a click outside, `Temporal`, `using`
- **Not everywhere:** `moveBefore()` is missing in Safari. The Sanitizer API is missing in Safari. **HTML that replaces a part of the page without code (`<template for>`)** is only in Chrome and Edge, since 150. It is [in the HTML standard, and the two others are for it](https://gleamhub.net/en/media/0919-declarative-partial-updates-html-standard-existing-site/) [S]
- **[Signals](https://github.com/tc39/proposal-signals) are still at stage 1**, last discussed in [June 2024](https://github.com/tc39/proposals/blob/main/stage-1-proposals.md). An article that says stage 4 is wrong
- **[DOM Parts](https://github.com/WICG/webcomponents/blob/gh-pages/proposals/DOM-Parts.md):** a proposal in no browser. Its [successor](https://github.com/justinfagnani/dom-templating-api-proposal/blob/main/EXPLAINER.md) is a draft from 2025 [S]
- **[WebMCP](https://developer.chrome.com/docs/ai/webmcp)**, pages that offer tools to agents, is a trial in Chrome since 149 [S]

## Part 2: the prosecution

You choose a library for a team and its agents, for five years. Ten reasons not to take jods.

**1. The goal is agents, and agents do worse with it.** In our own test jods passes the fewest hidden tests, 98.3%, and Svelte, Vue, Solid, Angular, Preact and React 100%. Agents need 424,000 tokens with jods, 175,000 with Svelte and 165,000 with Vue (`bench/agents/least/RESULTS.md`). Our own rule said "stop, and drop 'best for agents'".
*To answer it:* the same test with 5.x and `AGENTS.d.ts`, also with a stronger model. At least as many tests as Svelte, and at most 20% more tokens. If not, change the goal.

**2. No model knows it, and it changes faster than a model can learn.** 8 of 9 builders searched in `node_modules/jods`. Svelte needed more than a year to get into the models, with a stable API and a large community. What a model learns from jods 3 or 4 today is wrong for 5: `setState`, `back()`, the arguments of `onUpdate`.
*To answer it:* freeze the main calls for a year. Keep the page for agents under 5 kB. Stay close to what models know, such as the templates of Lit.

**3. "The least code" is not true.** The lead over Svelte and Vue comes from one app of three. With one common package Svelte needs 85 lines there, Vue 95 and jods 97. In the other two apps it is a tie (#484).
*To answer it:* a larger app, all sides with their usual packages, the rule written down first.

**4. Plain objects and lit-html do the same with half of the bytes.** Three apps, all tests passed: jods 441 lines and 35.6 kB, lit-html 463 lines and 16.0 kB, as fast with 1,000 rows (`yard/README.md`). So all of jods saves 5% of the lines and costs 20 kB. The store alone is 3.4 kB, Valtio 1 kB.
*To answer it:* name what the 20 kB buy, which means undo, saving and tabs that are right. Then make them smaller. If plain objects win a larger app too, take that design.

**5. It is not fast where size matters, and we do not know how slow.** Our page test stops at 1,000 rows. When one row changes, the code of all rows runs again. With a list of 10,000 items, taking over a letter from another tab blocks the page for 150 ms (#461). With 100 subscribers Valtio is 6 times and Zustand 19 times as fast. Preact signals are 13 times as fast at computed values (`benchmarks.md`). In 5.0.0, writing to each of 4,000 shown rows took 65 ms, until 5.0.4 the next day.
*To answer it:* publish 10,000 rows, a slow phone, and a large app, next to Solid and Svelte. Rows that draw alone, without extra code.

**6. Four major versions in eight days.** By our changelog: 2.0 on 18 December, 3.0 on the 20th, 4.0 on the 24th, 5.0 on the 25th. At least 22 versions in the last three days. Preact went from 10 to 11 in seven years. Vue is on version 3 since 2020. `SECURITY.md` says only 4.x gets fixes, and the newest is 5.0.5. pnpm 11 [waits a day](https://pnpm.io/supply-chain-security) before it installs a new version [S], so its users would mostly not even get our latest fix (**Guess**, not tried).
*To answer it:* 6.0 as the last break for at least twelve months. One release a week. A tool that finds old calls. A supported version, with an end date.

**7. It lost and leaked data until this week.** All 19 versions from 1.1 to 3.4 send keys that were marked as private, and a second tab can lose an edit (#340). In 4.7.1, 862 of 8,033 typed letters were lost with two tabs open. The repair in 4.9 helps, but 144 of 1,373 edits at the same moment were still lost (#461). Also open: the last write can be lost with `persist/local` and sync in two tabs (#430), and saved data after the Back button (#517). The README warns about the old versions. npm does not, and there is no security notice (open points of #340).
*To answer it:* do the open points of #340 this week. Six months without a new way to lose data. Then someone from outside looks for one.

**8. Nobody uses it, and one person decides.** Two stars, no known users (#340). 565 of 628 commits are from this December. Mostly agents write it, and agents review it. You cannot hire for it, and there are no answers on the web. In 2026 even [axios](https://www.sans.org/blog/axios-npm-supply-chain-compromise-malicious-packages-remote-access-trojan) was poisoned through one stolen login [S]. Here, merging one PR publishes.
*To answer it:* three real apps by other people, in use for half a year. A second person who may release. Each release approved by hand. A written way out: how to leave jods in a day.

**9. Half of an app is missing.** jods takes over HTML from a server, but does not make it. No routes. No menus, dialogs or date fields that work with a screen reader, by choice. TypeScript does not check what you write into a template: a wrong property or event name is only text. React, Vue, Svelte, Solid and Angular can check that before the page runs, and agents live from such errors. The cheapest stacks for agents all send HTML from the server.
*To answer it:* one tested recipe each for Astro or Hono, for routes, and for a kit of accessible Web Components. A check for templates that agents can run.

**10. "Made for agents" is not a free place any more.** Solid has 76 errors with repairs. Next.js tests 43 models. Angular turns forms into tools. Svelte has an MCP server on npm, ours has to be built by hand. TanStack gives our best idea, checking with models, to everybody. All of them have users too.
*To answer it:* be better in one thing they cannot copy soon, and say only that.

## Part 3: the defence

Three things where jods could be the best in the world.

**A. One plain write, and everything follows.** `list.items.push(x)`, and the page, undo, saving and the other tab follow. No framework has all of this inside. Without extra packages, agents wrote that app in 121 lines with jods, 179 with Svelte and 223 with React. With packages the others are as short, but then two or three packages have to fit together, and someone has to choose them. The honest other half: those longer apps passed all tests, and 7 of 8 with jods failed one. TinyBase comes closest, but not with plain objects, and it brings no components.

**B. Proof instead of promise.** Models of undo, saving and sync that run against the real build, 168 model checks, and random programs. They found #430 before any user did. I found this in one other library of the field, TanStack DB, and in none that also draws the page. When agents write the code, "who checked it" is worth more than "how short is it".

**C. Honest numbers, and small enough to read.** We test with hidden tests, write down before what would prove us wrong, and publish when we lose. Next.js tests only Next.js. And the page an agent needs is 4.6 kB. Solid's cheat sheet is 34 kB and its repair guide 63 kB. An unknown library has to fit into the prompt, and jods does.

What speaks for all three: with other models the order by code size stays the same. So if jods is shorter, it will be shorter for most agents.

**The niche, within a year: small tools that keep people's data, on one page, without a server and without a build step.** Lists, trackers, forms, editors, planners, tools inside a company. An agent makes them in one go, often as one HTML file. htmx and Next.js want a server there, and Svelte and Solid want a build. So the rivals are Preact, Alpine, Lit, and plain objects with lit-html, and none of them brings undo, saving and tabs. In our test, agents wrote these by hand and passed all tests, but with nearly twice the code. **Guess:** this kind of page grows fastest now. I have no number for it.

**The one thing that nobody else has:**

> You change a plain object, and the page, undo, saving and the other tab follow, **with checks by machine that nothing gets lost.**

The parts exist elsewhere. The whole does not. **But today the second half of the sentence is not true.** It becomes true when #430, #461 and #517 are closed. That is the work for 6.0, and it is worth more than any new syntax.

## Part 4: five things to take from others

| What | From | How, small | When |
| --- | --- | --- | --- |
| **Errors with a code and a repair** | Solid 2 | Each message in development gets a code. One file in the package says what to change. The message names that file. Nothing in the production build. Start with the mistakes that builders really made, in `bench/agents/RESULTS.md` | 6.x |
| **Check the checks** | TanStack Oracles | Run its gap report once on `history`, `persist/local` and `sync`: which planted faults does no test notice? Only for us, users get nothing new to install. A day of work | 6.x |
| **An upgrade checker** | htmx 4 | [htmx has a command that finds old code](https://blog.openreplay.com/htmx-4-0-release/), a switch for the old way, and a skill for agents [S]. For us: one script that finds `setState(`, `back()`, `onUpdate((state` | with 6.0 |
| **"Why did this run?"** | Solid 2 | In development: which value changed, and which click wrote it. jods already notes every read, so most of it is there | 6.x or 7.0 |
| **The app as a tool for agents** | Angular, WebMCP | A store and its methods are already plain data and plain functions. A recipe of some 20 lines that offers them to an agent in the browser. A package only if WebMCP leaves the trial | recipe now, code in 7.0 |

And one thing to do at once, because it is cheap and nobody can say we made the rules: **run jods in the public benchmark above**, as a stack of its own. Five runs cost about $20 (**Guess**, from the prices in the table). Write down first: with fewer than 1,492 lines and less than $2.98 jods beats "no framework". If it does not, that is the headline.

## What I did not check

- Sizes by my own measurement. A script of mine for that was blocked, so the sizes are from the projects, from the benchmark above and from our own files
- Downloads, stars of others, and what companies use. Those sites are closed from here
- The studies marked [S]: I read summaries, not the papers
- The code of 5.0.5 for #430, #461 and #517. I read the issues, which are from 24 and 25 December
- Whether TinyBase, Legend State or Valtio lose data in the cases where jods did. **This would be a strong test for claim B, and nobody has done it**
