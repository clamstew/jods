---
sidebar_position: 30
title: About jods
description: Why jods exists, what it puts first, and where it came from
---

# ✨ About jods

**jods wants to make correct web apps with less code**, written by you, by a coding agent, or by both.

The name is short for JavaScript Object [Dynamics System](./dynamics-system): change a plain object, and the page follows.

## Why another library?

Browsers already have components, events and forms. What they lack is a simple way to keep the page in step with your data. jods adds that, and little else.

- **Few things to learn.** State is an object, and a component is a class with one method, `render()`.
- **Less code.** The three components in [our comparison](./guides/web-components#by-hand) took less than half the code of the same three by hand. By hand was smaller and faster to run.
- **Good for coding agents.** Plain objects and plain HTML leave less to get wrong. There is also an [`llms.txt`](https://jods.run/llms.txt) for them to read. We have not yet proved that agents do better with jods. [We plan to test it](https://github.com/clamstew/jods/issues/304).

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
- **A tool for editing one text together.** When many people type in the same text or list, use [Yjs](https://yjs.dev) or [Automerge](https://automerge.org).
- **Old and proven.** jods is young and largely written by AI agents. We test it hard and say what we find, also when it is bad.

To choose between jods and other libraries, see the [comparison](./comparison).

## How it started

[Clay Stewart](https://github.com/clamstew) wanted the name on npm. The first joke was a job queue: jods, for jobs. In April 2025 he wrote the README, and the library the same evening: an object you can change, and code that hears about it.

- **Spring 2025:** signals, so that a change reaches only what reads it. Then React, Preact and Remix.
- **December 2026:** a rebuild by a team of coding agents, with Web Components, and the bugs they found in each other's work.
- **Version 4, December 2026:** Web Components first. [What changed](./upgrading).

**Pip** the squirrel holds your data. **Dewey** the duck writes the code.

## Take part

Found a bug, or something odd in these pages? [Open an issue](https://github.com/clamstew/jods/issues). To change something yourself, start with the [contribution guide](https://github.com/clamstew/jods/blob/main/CONTRIBUTING.md).

Find Clay here:

- [GitHub](https://github.com/clamstew)
- [X](https://x.com/clay_stewart)
- [LinkedIn](https://www.linkedin.com/in/claystewart/)
