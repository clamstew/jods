# 🐿️ 🦆 Introduction to jods

> **jods is a Web Components abstraction with a real store.** Your state is a plain JavaScript object. Change it, and every component that shows it updates.

A to-do list. It is saved on the device, and undo takes back what was done on this page.

`page.js`

```js
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { history } from "jods/history";
import { persist } from "jods/live";

const todos = store({
  items: [],
  left: computed(
    () =>
      todos.items.filter(
        (todo) => !todo.done,
      ).length,
  ),
});
persist(todos, "todos");
const todosHistory = history(todos);

// What someone is typing: its own
// store, so it is not saved and
// makes no undo steps.
const form = store({ text: "" });

function add() {
  const text = form.text.trim();
  if (!text) return;
  const id = crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random()
        .toString(36)
        .slice(2);
  todos.items.push({
    id,
    text,
    done: false,
  });
  form.text = "";
}

class TodoApp extends JodsElement {
  render() {
    return html`
      <input
        .value=${form.text}
        @input=${(event) =>
          (form.text =
            event.target.value)}
        @keydown=${(event) =>
          event.key === "Enter" &&
          add()}
      />
      <button
        type="button"
        @click=${add}
      >Add</button>
      <ul>
        ${todos.items.map(
          (todo) => html`
            <li key=${todo.id}>
              <label>
                <input
                  type="checkbox"
                  .checked=${todo.done}
                  @change=${() =>
                    (todo.done =
                      !todo.done)}
                />
                ${todo.text}
              </label>
              <button
                type="button"
                @click=${() =>
                  (todos.items =
                    todos.items.filter(
                      (item) =>
                        item.id !==
                        todo.id,
                    ))}
              >Remove</button>
            </li>
          `,
        )}
      </ul>
      <p>${todos.left} left</p>
      <button
        type="button"
        ?disabled=${
          !todosHistory.canUndo
        }
        @click=${todosHistory.undo}
      >Undo</button>
      <button
        type="button"
        ?disabled=${
          !todosHistory.canRedo
        }
        @click=${todosHistory.redo}
      >Redo</button>
    `;
  }
}
TodoApp.define("todo-app");
```

```html
<todo-app></todo-app>
```

That is a complete app. Add a todo, and the list, the count and Undo change. There are no actions, reducers or setters to learn, and you do not subscribe or clean up. The markup is `jods/html`. For a smaller bundle, [`jods/h`](https://jods.run/guides/web-components.md#when-to-use-which) writes the same page with `h()`. `jods/element` is the class under both. To share the list with other people, add `sync()` from `jods/live`.

`crypto.randomUUID()` needs HTTPS or localhost, and a recent runtime. Else: `Math.random().toString(36).slice(2)`.

## Install

```bash
npm install jods
```

To try it in a real project, follow the [quickstart](https://jods.run/tutorials/quickstart.md). It takes 5-10 minutes.

**Browsers:** Chrome and Edge 93, Firefox 92, Safari 15.4, or later. CSS in `static styles` needs Firefox 101 or Safari 16.4. **Node:** 18 or later. `crypto.randomUUID()` needs HTTPS or localhost.

## Values that follow from other values

`left` is a `computed()` in the store. Read `todos.left` like any other key.

```js
const id = crypto.randomUUID
  ? crypto.randomUUID()
  : Math.random().toString(36).slice(2);
todos.items.push({
  id,
  text: "milk",
  done: false,
});
todos.left; // 1
todos.items[0].done = true;
todos.left; // 0
```

Use it in `render()` like any other value. A `computed()` updates by itself, and runs again only when something it reads has changed.

In TypeScript, put it in the store from the start, with a return type: `left: computed((): number => ...)`. Give an empty list its type too: `items: [] as Todo[]`. A getter (`get left()`) works too, but runs again each time it is read. `computed()` keeps its result.

## Already using React or Preact?

Use only the store. You can move over one component at a time later, or not at all:

```jsx
// or from "jods/preact"
import { useJods } from "jods/react";

function TodoLeft() {
  const { left } = useJods(todos);
  return <p>{left} left</p>;
}
```

The component renders again when something that it read changes.

## Do more with the same object

```js
import { json, onUpdate } from "jods";

// Runs now, and after every change
onUpdate(todos, () => {
  console.log(todos.left);
});

// { items: [...], left: 0 }
json(todos);
```

`persist()` and `history()` are already in the app above. Each extra is its own import, so you only ship what you use:

| You want to | Use |
| --- | --- |
| Build components without a framework | [`jods/html`](https://jods.run/guides/web-components.md), then [`jods/h`](https://jods.run/guides/web-components.md#when-to-use-which), then [`jods/element`](https://jods.run/guides/web-components.md) |
| Use React, Preact, Remix or React Router | [Framework integrations](https://jods.run/guides/framework-integrations.md) |
| Undo and redo | [`jods/history`](https://jods.run/time-travel-debugging.md) |
| Keep state after a reload, in every tab | [`jods/live`](https://jods.run/guides/save-and-share.md) |
| Share it between people | [`jods/live`](https://jods.run/guides/save-and-share.md#with-everybody-else) |
| Show data as it arrives | [`jods/stream`](https://jods.run/streaming.md) |
| Translate your app | [`jods/i18n`](https://jods.run/i18n.md) |

The core has no dependencies. See [exact sizes](https://jods.run/bundle-size.md).

## Next

- [⚡ Quickstart: an acorn counter](https://jods.run/tutorials/quickstart.md) (5-10 minutes)
- [🌀 The idea behind jods](https://jods.run/dynamics-system.md), in one example
- [🧩 Organize your state](https://jods.run/guides/complex-state-patterns.md) when the app grows
- [⚡ Which tool when](https://jods.run/guides/performance-best-practices.md), on one page
- [🧠 Build an LLM chat portal](https://jods.run/tutorials/llm-portal.md) (30 minutes)
