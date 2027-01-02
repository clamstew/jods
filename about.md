# About jods

> Why jods exists, what it puts first, and where it came from

# ✨ About jods

**jods helps you build correct web apps with less code**, whether you write it, a coding agent does, or both.

The name is short for JSON [Dynamics System](https://jods.run/dynamics-system.md): change a plain object, and the page follows.

## Why another library?

Browsers already have components, events and forms. What they lack is a simple way to keep the page in step with your data. jods adds that, and little else.

- **Few things to learn.** State is an object, and a component is a class with one method, `render()`.
- **Less code.** The three components in [our comparison](https://jods.run/guides/web-components.md#by-hand) took less than half the code of the same three by hand. The versions by hand were a smaller download, and usually faster.
- **For coding agents too.** There is an [`llms.txt`](https://jods.run/llms.txt) for them to read. In [our first test](https://github.com/clamstew/jods/blob/main/bench/agents/RESULTS.md), agents passed 98% of the hidden tests with jods and with lit-html, and all of them with React and Preact. The apps with jods had a quarter fewer lines than those with React, but took more tokens to write. Against Svelte and Vue, the lead in lines came from [only one of three apps](https://github.com/clamstew/jods/blob/main/bench/agents/least/RESULTS.md).

## What comes first

When two goals conflict, the higher one wins:

1. **Correct.** Never lose or leak someone's data.
2. **Clear.** The obvious call works, and a wrong one fails loudly.
3. **Less code** for you.
4. **Small.** You download only what you import, and the core has no dependencies.
5. **Fast.**

The [constitution](https://github.com/clamstew/jods/blob/main/CONSTITUTION.md) has the full list, and the questions that are still open.

## What jods is not

- **A full framework.** You choose your own router, styling and components.
- **A tool for editing one text together.** When many people type in the same text, use [Yjs](https://yjs.dev) or [Automerge](https://automerge.org).
- **A library with years of use behind it.** jods is young, and AI agents wrote most of it. Version 4 is the first we recommend for production. We test it hard and publish what we find, good or bad.

To choose between jods and other libraries, see the [comparison](https://jods.run/comparison.md).

## How it started

[Clay Stewart](https://github.com/clamstew) wanted a short name on npm. The first idea was a job queue: jods, for jobs. One evening in April 2025 he wrote a README for something else, an object that tells your code when it changes, and then most of the library.

- **Spring 2025:** React and Preact within days. Then notes on who reads what, so that a change reaches only its readers. Then Remix.
- **December 2026:** a team of coding agents rebuilt it, added Web Components, and fixed the bugs they found in each other's work.
- **Version 4, December 2026:** the first version for production, with Web Components first. [What changed](https://jods.run/upgrading.md#from-version-3).
- **Version 5:** less memory and less code. [What changed](https://jods.run/upgrading.md).
- **Version 6:** change-based undo, `onUpdate` follows only what it reads, `jods/context` is removed, and sync has no default message size limit. [What changed](https://jods.run/upgrading.md#from-version-5).
- **Version 7:** who listens hears once, when your code is done. `onUpdate()` and `json()` replace `subscribe()` and `getState()`. `jods/live` saves a store with one line, and shows it on every other screen. [What changed](https://jods.run/upgrading.md#from-version-6).

The two on the homepage are **Pip** the squirrel, who holds your data, and **Dewey** the duck, who writes the code.

## Take part

Found a bug, or something odd in these pages? [Open an issue](https://github.com/clamstew/jods/issues). To change something yourself, start with the [contribution guide](https://github.com/clamstew/jods/blob/main/CONTRIBUTING.md).

Find Clay here:

- [GitHub](https://github.com/clamstew)
- [X](https://x.com/clay_stewart)
- [LinkedIn](https://www.linkedin.com/in/claystewart/)
