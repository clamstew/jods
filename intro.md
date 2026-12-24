# 🐿️ 🦆 Introduction to jods

> **jods keeps your page in step with your data.** Your data, or state, is a plain JavaScript object. Change it, and every component that shows it updates.

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const stash = store({ acorns: [], goal: 3 });

class AcornStash extends JodsElement {
  render() {
    return html`
      <p>${stash.acorns.length} of ${stash.goal}</p>
      <button @click=${() => stash.acorns.push("oak")}>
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

## Values that follow from other values

```js
import { computed } from "jods";

stash.missing = computed(() => stash.goal - stash.acorns.length);
stash.missing; // 3
stash.acorns.push("oak");
stash.missing; // 2
```

Use it in `render()` like any other value. A `computed()` updates by itself, and runs again only when something it reads has changed.

In TypeScript, put it in the store from the start, with a return type: `missing: computed((): number => ...)`. Give an empty list its type too: `acorns: [] as string[]`. A plain getter (`get missing()`) does not update.

## Already using React or Preact?

Use only the store. You can move over one component at a time later, or not at all:

```jsx
import { useJods } from "jods/react"; // or "jods/preact"

function AcornStash() {
  const { missing } = useJods(stash);
  return (
    <button onClick={() => stash.acorns.push("oak")}>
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

onUpdate(stash, () => console.log(stash.missing)); // now, and on change
json(stash); // { acorns: ["oak"], goal: 3, missing: 2 }

persist(stash, "stash"); // still there after a reload
const undo = history(stash);
stash.goal = 10;
undo.back(); // goal is 3 again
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
