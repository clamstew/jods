---
sidebar_position: 1
---

# 🐿️ 🦆 Introduction to jods

**jods is a Web Components abstraction with a real store.** Your state is a plain JavaScript object. Change it, and every component that shows it updates.

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const stash = store({ acorns: 0, goal: 3 });

class AcornStash extends JodsElement {
  render() {
    return html`
      <p>${stash.acorns} of ${stash.goal}</p>
      <button @click=${() => stash.acorns++}>
        Add an acorn
      </button>
    `;
  }
}
AcornStash.define("acorn-stash");
```

```html
<acorn-stash></acorn-stash>
```

That is a complete component. Press the button, and only the number changes. There are no actions, reducers or setters to learn, and you do not subscribe or clean up.

## Install

```bash
npm install jods
```

To try it in a real project, follow the [quickstart](./tutorials/quickstart). It takes 5-10 minutes.

**Browsers:** Chrome and Edge 93, Firefox 92, Safari 15.4, or later. CSS in `static styles` needs Firefox 101 or Safari 16.4. **Node:** 18 or later.

## Values that follow from other values

```js
import { computed } from "jods";

stash.missing = computed(
  () => stash.goal - stash.acorns
);
stash.missing; // 3
stash.acorns++;
stash.missing; // 2
```

Use it in `render()` like any other value. A `computed()` updates by itself, and runs again only when something it reads has changed.

In TypeScript, put it in the store from the start, with a return type: `missing: computed((): number => ...)`. Give an empty list its type too: `names: [] as string[]`. A getter (`get missing()`) works too, but runs again each time it is read. `computed()` keeps its result.

## Already using React or Preact?

Use only the store. You can move over one component at a time later, or not at all:

```jsx
// or from "jods/preact"
import { useJods } from "jods/react";

function AcornStash() {
  const { missing } = useJods(stash);
  return (
    <button onClick={() => stash.acorns++}>
      {missing} to go
    </button>
  );
}
```

The component renders again when something that it read changes.

## Do more with the same object

```js
import { json, onUpdate } from "jods";
import { history } from "jods/history";
import { persist } from "jods/persist";

// Runs now, and after every change
onUpdate(stash, () => {
  console.log(stash.missing);
});

// { acorns: 1, goal: 3, missing: 2 }
json(stash);

// Still there after a reload
persist(stash, "stash");

const stashHistory = history(stash);
stash.goal = 10;
stashHistory.undo(); // goal is 3 again
```

Each extra is its own import, so you only ship what you use:

| You want to | Use |
| --- | --- |
| Build components without a framework | [`jods/element` and `jods/html`](./guides/web-components) |
| Use React, Preact, Remix or React Router | [Framework integrations](./guides/framework-integrations) |
| Undo and redo | [`jods/history`](./time-travel-debugging) |
| Keep state after a reload, in every tab | [`jods/persist`](./guides/save-and-share) |
| Share it between people | [`jods/live`](./guides/save-and-share#with-everybody-else) |
| Show data as it arrives | [`jods/stream`](./streaming) |
| Translate your app | [`jods/i18n`](./i18n) |

The core has no dependencies. See [exact sizes](./bundle-size).

## Next

- [⚡ Quickstart: an acorn counter](./tutorials/quickstart) (5-10 minutes)
- [🌀 The idea behind jods](./dynamics-system), in one example
- [🧩 Organize your state](./guides/complex-state-patterns) when the app grows
- [⚡ Which tool when](./guides/performance-best-practices), on one page
- [🧠 Build an LLM chat portal](./tutorials/llm-portal) (30 minutes)
