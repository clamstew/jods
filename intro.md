# 🐿️ 🦆 Introduction to jods

> **jods is a Web Components abstraction with a real store.** Your state is a plain JavaScript object. Change it, and every component that shows it updates.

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

To try it in a real project, follow the [quickstart](https://jods.run/tutorials/quickstart.md). It takes 5-10 minutes.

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

The component renders again when the store changes.

## Do more with the same object

```js
import { json, onUpdate } from "jods";
import { history } from "jods/history";
import { persist } from "jods/persist/local";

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
| Build components without a framework | [`jods/element` and `jods/html`](https://jods.run/guides/web-components.md) |
| Use React, Preact, Remix or React Router | [Framework integrations](https://jods.run/guides/framework-integrations.md) |
| Undo and redo | [`jods/history`](https://jods.run/time-travel-debugging.md) |
| Keep state after a reload | [`jods/persist`](https://jods.run/state-persistence.md) |
| Share state between people or tabs | [`jods/sync`](https://jods.run/sync/framework-integration.md) |
| Show data as it arrives | [`jods/stream`](https://jods.run/streaming.md) |
| Translate your app | [`jods/i18n`](https://jods.run/i18n.md) |

The core has no dependencies. See [exact sizes](https://jods.run/bundle-size.md).

## Next

- [⚡ Quickstart: an acorn counter](https://jods.run/tutorials/quickstart.md) (5-10 minutes)
- [🌀 The idea behind jods](https://jods.run/dynamics-system.md), in one example
- [🧩 Organize your state](https://jods.run/guides/complex-state-patterns.md) when the app grows
- [⚡ Which tool when](https://jods.run/guides/performance-best-practices.md), on one page
- [🧠 Build an LLM chat portal](https://jods.run/tutorials/llm-portal.md) (30 minutes)
