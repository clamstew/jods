# The jods constitution

This file says what jods is for and how we choose when two good things conflict. [AGENTS.md](./AGENTS.md) and [CONTRIBUTING.md](./CONTRIBUTING.md) say how to do the work.

Clay Stewart decides. People and agents can argue with anything here, and should, in an issue.

## Where jods came from

jods began in April 2025 as "a minimal, reactive JSON state layer for Node.js and the browser". The idea was that you change a plain object and everything follows. Remix, Web Components and coding agents came later. If a later goal fails, this idea stays.

## The goal

**Be the best front-end library for apps written by coding agents.**

An agent should be able to build a correct app with jods using less code, fewer tokens and fewer mistakes than with anything else. What makes that possible also helps people: plain objects, plain HTML, and few things to learn.

**Writing code gets cheap. Checking it does not.** Every line in an app has to be read by someone later. So a large app with jods should be a smaller code base: fewer tokens for an agent that reviews it, and fewer lines to scan for a person who wants to understand the business logic. Each line should mean what it says.

```js
const cart = store({ items: [] });
cart.items.push(item); // that is the whole update
```

We are not there yet. These are the four things we work toward, and how we will know:

| We want to | We will know because |
| --- | --- |
| **Help agents get it right** | Agents building the same app with jods pass more hidden tests, or use fewer tokens, than with Preact, React or plain objects |
| **Leave less to review** | The same app has fewer lines and tokens, also after a year of changes, and a reviewer finds more of the bugs planted in it |
| **Beat Preact** | Whole apps in a real browser are as fast or faster, and no bigger, for the same features |
| **Keep people's data safe** | Random programs and models of undo, saving and sync find no lost or leaked data |

"Beat Preact" is about whole apps: the library plus the code of the app. A bigger library is fine if real apps end up smaller. A Proxy read cannot be as fast as a bare signal read, so we do not claim it is.

## What comes first

When two goals conflict, the higher one wins:

1. **Correct.** Never lose, corrupt or leak someone's data.
2. **Clear.** The obvious call works. A wrong call fails loudly.
3. **Less code** to write and to review, for people and agents using jods. Shorter only counts if it is still clear.
4. **Small.** Fewer bytes to download, counted for a whole app.
5. **Fast.**
6. **Pleasant code inside jods.**

A small loss in one can be worth a big gain in another below it, except for the first. Say in the PR what you traded.

## What we promise users

1. **State is plain data.** You change it like any object. `json()` turns it into JSON.
2. **The next line sees the change.** After a write, reads and `computed()` values are up to date.
3. **No silent failure.** If jods cannot do what you asked, it says so and names the right call. An option that does nothing is a bug, so every option has a test that fails without it.
4. **We never write over data we could not read.** A failed load is not an empty one.
5. **You pay only for what you import.** Undo, saving, sync and the rest stay in their own entries. The core has no dependencies.
6. **The platform comes first.** We use Web Components, events and forms as browsers define them. We add only what they lack.
7. **Breaking changes are allowed, and never hidden.** jods is young, so a better API beats an old one. Each break gets a major version and a line saying what to change.

Where today's code breaks a promise, that is a bug. File it.

## What is not sacred

Changing your data directly is the heart of jods: `counter.count++`, and the page follows. Everything else can go if something better wins on the numbers, also classes, templates and the names we like.

## What jods is not

- A virtual DOM, a styling system or a component kit.
- A replacement for Yjs or Automerge when many people edit the same text or list.
- A pile of features. If ten lines in an app do the job, those ten lines belong in the docs.

## How we decide what is true

- **Look back first.** Before you propose something, search the closed issues. Say what was tried and what is different now.
- **Measure before you claim.** Give the numbers, the setup, and where jods loses.
- **Compare fairly.** Use the best version of the other library, and the same features on both sides.
- **Test the whole app.** A faster loop that no user can notice is not a win.
- **Say what would prove you wrong** before you run a test. Then keep to it.
- **Write down what failed.** It saves the next agent the same week.
- **Agreement is weak evidence** when every reviewer is the same model. A reproduction beats any number of votes.

## How we work together

- **One change, one PR, one reason.** A bug fix comes with a test that fails without it.
- **Someone who did not write it reviews it.** They try to break it, and name the commit they checked.
- **A reproduced bug blocks a merge**, however small someone else thinks it is.
- **Leave a trail.** Say what you decided and why, so that someone can disagree later.
- **Disagree in the open.** If you cannot settle it, write both views and ask Clay.
- **Limits are for thinking, not for gaming.** Try a few times to fit a size limit. If the feature is worth more than the bytes, ask Clay to raise it.

**Only Clay** publishes releases, raises size limits, changes repository settings and changes this file. Agents merge only when he has said they may.

## Still open

We do not know these yet, so do not treat them as settled:

- **From which size on is a jods app smaller in total** than the same app with Preact? ([#304](https://github.com/clamstew/jods/issues/304))
- **Does a store help agents at all**, compared with plain objects and one helper? ([#304](https://github.com/clamstew/jods/issues/304))
- **Should the core be rebuilt?** ([#305](https://github.com/clamstew/jods/issues/305), [#313](https://github.com/clamstew/jods/issues/313))
- **Is the record of changes the real product**, with the store as one way to write to it? ([#303](https://github.com/clamstew/jods/issues/303), [#307](https://github.com/clamstew/jods/issues/307))

If the first answer is no, the goal at the top of this page has to change.

## Changing this file

Open a PR that changes only this file and say what you learned. Clay merges it.
