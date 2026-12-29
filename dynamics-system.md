# What is a Dynamics System?

> The one idea behind jods, in one example

# 🌀 What is a Dynamics System?

**You say what is true. The rest follows.** That is the idea behind jods, and behind its name: **J**S**O**N **D**ynamics **S**ystem.

A spreadsheet works the same way. You type a number in one cell, and the totals and the chart follow. Nobody tells the chart to update.

## Three parts

First, your tools:

```js
import { store, computed, onUpdate } from "jods"; // facts, rules, reactions
import { JodsElement } from "jods/element"; // a component
import { html } from "jods/html"; // what it shows
```

**1. Facts.** What you know, in a plain object:

```js
const stash = store({ acorns: 0, goal: 10 });
```

**2. Rules.** What follows from the facts:

```js
stash.missing = computed(() => Math.max(0, stash.goal - stash.acorns));
stash.full = computed(() => stash.missing === 0);
```

**3. Reactions.** What people should see:

```js
class AcornStash extends JodsElement {
  render() {
    return html`<p>${stash.full ? "Full!" : `${stash.missing} to go`}</p>`;
  }
}
AcornStash.define("acorn-stash");

onUpdate(stash, () => {
  document.title = stash.full ? "Full!" : "Gathering";
});
```

Now change a fact:

```js
stash.acorns = 10;
```

`missing` is 0, `full` is true, and the title of the tab says "Full!". A moment later, the page says it too. The line that made the change knows about none of them.

## Why not do it by hand?

Without this, every change must remember everything that depends on it:

```js
let acorns = 0;
let goal = 10;

function addAcorn() {
  acorns++;
  showMissing();
  showFull();
  setTitle();
}

function setGoal(next) {
  goal = next;
  showMissing();
  showFull(); // forgot setTitle(): the title is now wrong
}
```

The app gets harder with every new thing on the page. With rules and reactions, a new thing on the page is one more reader, and the code that changes facts stays as it is.

## What you get from it

- **One place for each fact.** You do not keep `full` in step with `acorns`. It is worked out.
- **Less work for the browser.** jods notes what each rule and each component reads, and runs only those again. In React, `useJods` follows the same rule. In Preact, `useJods` still runs the component on every change to the store.
- **Undo, saving and sync.** The facts are one plain object, so [`history`](https://jods.run/time-travel-debugging.md), [`persist`](https://jods.run/state-persistence.md) and [`sync`](https://jods.run/sync/framework-integration.md) can record, save or send the changes.
- **Fewer places to look, for you and for a coding agent.** To add a feature, change a fact or add a rule. You do not have to find every place that must be told.

## Three habits

1. **Store facts, not results.** If you can work it out, make it a `computed()`.
2. **Change the object itself.** `stash.goal = 5`, not a new copy of the store.
3. **Keep rules quiet.** A `computed()` only works out a value. Saving, sending or logging belongs in an event handler or in `onUpdate`.

## Next

- [🔁 What happens when you write](https://jods.run/guides/state-update-flow.md): what runs now, and what runs soon
- [🧩 Organize your state](https://jods.run/guides/complex-state-patterns.md): one store or several
- [🧱 Web Components](https://jods.run/guides/web-components.md): the page as a reaction
- [⚖️ Comparison](https://jods.run/comparison.md) with Redux, Zustand and others
