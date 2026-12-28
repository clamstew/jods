---
sidebar_position: 5
---

# 🕰️ Undo and Time Travel

`history()` records the changes in a store. Use it for undo and redo buttons, or to look at every step while you debug.

```js
import { store } from "jods";
import { history } from "jods/history";

const counter = store({ count: 0 });
const counterHistory = history(counter);

counter.count = 1;
counterHistory.flush();
counter.count = 2;

counterHistory.undo(); // count is 1
counterHistory.undo(); // count is 0
counterHistory.redo(); // count is 1
```

Name it after the store: `counter` and `counterHistory`. For `counterStore`, leave out `Store`.

## Undo and redo buttons {#undo}

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";

const note = store({ text: "" });
const noteHistory = history(note);

class NoteEditor extends JodsElement {
  render() {
    return html`
      <textarea
        .value=${note.text}
        @input=${event => note.text = event.target.value}
      ></textarea>
      <button
        ?disabled=${!noteHistory.canUndo}
        @click=${noteHistory.undo}
      >
        Undo
      </button>
      <button
        ?disabled=${!noteHistory.canRedo}
        @click=${noteHistory.redo}
      >
        Redo
      </button>
    `;
  }
}
NoteEditor.define("note-editor");
```

`render()` reads `canUndo` and `canRedo`, so the buttons follow by themselves. After a write, `canUndo` is already `true` if you read it in the same turn. `render()` and `onUpdate` that track it run in the microtask that seals the step.

From 4.6 on, the methods also work on their own, as in `@click=${noteHistory.undo}` or `const { undo, redo } = noteHistory`. With an older version, write `@click=${() => noteHistory.back()}`: `undo`, `redo`, `canUndo` and `canRedo` were called `back`, `forward`, `canBack` and `canForward`.

Read `canUndo`, `canRedo`, `currentIndex` and `length` from `noteHistory` each time. A copy goes stale without an error: the Undo button would stay disabled. For a step counter, write `${noteHistory.currentIndex} / ${noteHistory.length}`.

In React or Preact, read the store with the hook and write to the store:

```jsx
import { store } from "jods";
import { history } from "jods/history";
import { useJods } from "jods/react";

const counterStore = store({ count: 0 });
const counterHistory = history(counterStore);

function Counter() {
  const { count } = useJods(counterStore);
  return (
    <>
      <p>{count}</p>
      <button onClick={() => counterStore.count++}>Add</button>
      <button onClick={counterHistory.undo}>Undo</button>
    </>
  );
}
```

## What is one step? {#steps}

- **One turn is one step.** Writes in one synchronous JavaScript turn group into a single undo step, sealed in a microtask. A click handler that writes twice is one Undo. Call `flush()` to seal a step now, then go on writing for a new one. [`batch()`](./batch) still groups several writes as one step when they would otherwise span turns.
- **Typed text is one step.** The step ends after a pause of a second, or when anything else is written: another field, a button, another tab, `jods/sync`. Pasted text is its own undo step, as in editors. Deleting or replacing more than one letter at once also begins a new step, so that undo can bring the text back. A checkbox, a slider and a list to choose from are a step each time. It works when the `input` handler writes to the store, not when a timer or a request does so later. Before 4.7, each letter is a step.
- **With `throttleMs: 300`,** all changes within 300 ms of the first one are one step. That suits values that change by themselves, such as an answer that arrives in parts. The next change after that starts a new step.
- **`flush()` ends a step now.** Going on in the same field then starts a new one.
- **Undo takes back the last change to the store,** also when it came from another person or tab. With `jods/persist/local`, what another tab changed at once is one step. With `jods/sync` it can be several, one for each key. Put what should not be undone together into separate stores.
- **After an undo, a new change removes the redo steps.**
- **`computed()` values follow.** They are worked out again from the restored state.
- **A `Date`, `Map` or `Set` stays one** when you replace it. A change in a `Map` or `Set` is not a step, also when you put in a new one: use lists and plain objects for what people can undo. Added methods and computed values stay (no phantom steps). A replaced computed value comes back on `undo()`. Saved text that becomes a `Date` on load or hydrate is no step.

:::note In-place `Date` mutations are not undone

Mutating a `Date` in place is not seen by the store, so it is not a step. In return, `undo()` gives back the same `Date` object, as with a `Map`. Replace the `Date` to record a step.

```js
import { task } from "./stores";

// Before: the store does not see it, so it is not a step
task.due.setHours(9);

// After: replace the Date to record a step
const next = new Date(task.due);
next.setHours(9);
task.due = next;
```

:::

## Large stores {#large-stores}

Each step keeps only what that turn changed, not a full copy of the store. By default 50 steps are kept. One of them is the current one, so you can go back 49 steps.

- Put what can be undone in its own small store. Then undo also leaves the rest alone, such as an open menu.
- Set `maxEntries` for more or fewer steps.
- Call `destroy()` when you no longer need the history.

Using [`persist`](./state-persistence) too? Call `persist()` first, and `history()` after it. Otherwise undo can go back to before your data was loaded.

## Only in development {#only-in-development}

`history()` also records in production, because undo buttons need it. If you only want it for debugging, put it in a file of its own and load that file in development:

```js
// debug.js
import { history } from "jods/history";
import { cart } from "./stores.js";

window.cartHistory = history(cart);
```

```js
// main.js, at the top
if (import.meta.env.DEV) await import("./debug.js");
```

`import.meta.env.DEV` is for Vite. With webpack and most other bundlers, write `process.env.NODE_ENV !== "production"`. In Next.js, put that line in `instrumentation-client.js`, because `window` does not exist on the server.

The history starts with the store as it is when `debug.js` loads.

Now you can use it in the browser console, and the page follows:

```js
`${cartHistory.currentIndex} / ${cartHistory.length}`; // where you are / all steps
cartHistory.undo(); // one step back
cartHistory.travelTo(0); // the start
cartHistory.travelTo(cartHistory.length); // the latest step
```

To log each change while you work, use `onUpdate(cart, () => console.log(json(cart)))`.

The production build leaves out the whole file, and `jods/history` with it. That only works with `import()` inside the `if`. A normal `import` at the top of the file always ships.

All options and members are in the [API Reference](./api-reference#history).
