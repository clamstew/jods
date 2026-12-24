---
title: Web Components
description: Build components with a jods store and no framework
---

# Build Web Components

A component is a class with a `render()` method. Read a store in it, and the component updates when that value changes.

```js
// my-counter.js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

class MyCounter extends JodsElement {
  render() {
    return html`
      <button @click=${() => counter.count++}>+</button>
      <b>${counter.count}</b>
    `;
  }
}
MyCounter.define("my-counter");
```

Use it like any other HTML tag, in a plain page or inside React, Vue or Svelte:

```html
<my-counter></my-counter>
```

You do not subscribe or clean up. Several changes in one event give one render, and only the changed parts of the page are touched, so focus and typed text stay.

## State for one component or for many

A store outside the class, as above, is shared by every `<my-counter>`. For state that belongs to one element, make the store a field:

```js
class MyCounter extends JodsElement {
  state = store({ count: 0 });
  render() {
    return html`<button @click=${() => this.state.count++}>${this.state.count}</button>`;
  }
}
```

## Write markup

Inside `` html`...` ``:

| You write | It does |
| --- | --- |
| `${value}` | Shows text, a node, another template or a list. `null` and `false` show nothing. |
| `@click=${fn}` | Listens for an event |
| `.value=${text}` | Sets a property. Use it for inputs, objects and lists. |
| `class="card ${size}"` | Sets an attribute |
| `?disabled=${busy}` | Adds or removes an attribute |
| `key=${id}` | On a list row: keeps the row's elements when the list changes order |

To show only a list, put it in a template: return `` html`${rows}` ``.

Text is always shown as text, so user input cannot add HTML.

## Pass data in {#props}

List the inputs and their defaults in `static props`:

```js
class UserCard extends JodsElement {
  static props = { user: null, size: 40, compact: false };
  render({ user, size }) {
    return html`<img width=${size} src=${user.photo} /> ${user.name}`;
  }
}
UserCard.define("user-card");

// in another component
html`<user-card .user=${team.lead} size="64"></user-card>`;
```

The element is passed to `render()`, so you can take out the props you need. Take out values, not methods: call a method as `this.save()`.

In TypeScript, `static props` also gives you the types:

```ts
class UserCard extends JodsElement {
  static props = { user: null as User | null, size: 40 };
  render({ user, size }: typeof UserCard.props) {
    return html`<img width=${size} src=${user?.photo} /> ${user?.name}`;
  }
}
```

From 4.6 on, `extends JodsElement<typeof UserCard.props>` also types the element itself, so `this.size` and `card.size = 64` from other code are checked:

```ts
class UserCard extends JodsElement<typeof UserCard.props> {
  static props = { user: null as User | null, size: 40 };
  render({ user, size }: UserCard) {
    return html`<img width=${size} src=${user?.photo} /> ${user?.name}`;
  }
}
```

Objects, lists and functions go in with a dot: `.user=${...}`. Text, numbers and switches can also be plain attributes. To change a list you received, assign a new one: `this.items = [...this.items, x]`.

### Do props go into state? {#props-or-state}

Usually not. Pass the object from the store itself, and change it right there. Everyone who shows it updates:

```js
class TodoRow extends JodsElement {
  static props = { todo: null };
  render({ todo }) {
    return html`
      <button @click=${() => (todo.done = !todo.done)}>
        ${todo.done ? "✅" : "⬜"} ${todo.text}
      </button>
    `;
  }
}
TodoRow.define("todo-row");
```

```js
html`<todo-row .todo=${list.todos[0]}></todo-row>`;
```

Plain values, like `size` or a label, are props too. The parent changes them, and the element renders again.

**Copy a prop into state only when the user edits a draft**, for example a form with a Save button. Then the original stays as it is until they save:

```js
class TodoEdit extends JodsElement {
  static props = { todo: null };
  draft = store({ text: "" });
  copied = null;

  render({ todo }) {
    const { draft } = this;
    // Another todo: start a new draft.
    if (this.copied !== todo) {
      this.copied = todo;
      draft.text = todo.text;
    }
    return html`
      <input
        .value=${draft.text}
        @input=${(e) => (draft.text = e.target.value)}
      />
      <button @click=${() => (todo.text = draft.text)}>
        Save
      </button>
    `;
  }
}
TodoEdit.define("todo-edit");
```

In a list, give each row a `key`, so a draft stays with its row.

## Lists and inputs {#lists-and-inputs}

```js
const todos = store({ items: [{ id: 1, text: "Try jods", done: false }], draft: "" });

class TodoList extends JodsElement {
  add() {
    todos.items.push({ id: Date.now(), text: todos.draft, done: false });
    todos.draft = "";
  }
  render() {
    return html`
      <form @submit=${() => this.add()}>
        <input .value=${todos.draft} @input=${(event) => (todos.draft = event.target.value)} />
      </form>
      <ul>
        ${todos.items.map(
          (item) => html`<li key=${item.id}>
            <input type="checkbox" .checked=${item.done} @change=${() => (item.done = !item.done)} />
            ${item.text}
          </li>`
        )}
      </ul>
    `;
  }
}
TodoList.define("todo-list");
```

`push()` and `item.done = ...` update the page. With `key`, a row keeps its focus and typed text when others are added or moved.

The page does not reload: `@submit` on a form without `action` or `method` calls `preventDefault()` for you. A button that should not send the form needs `type="button"`.

## Start and stop other things

Use `onconnect()` for timers, page events and requests. Pass `this.signal`, and they stop when the element is removed:

```js
class LiveClock extends JodsElement {
  state = store({ now: new Date().toLocaleTimeString() });
  onconnect() {
    this.timer = setInterval(() => (this.state.now = new Date().toLocaleTimeString()), 1000);
    window.addEventListener("focus", () => this.update(), { signal: this.signal });
  }
  ondisconnect() {
    clearInterval(this.timer);
  }
  render() {
    return html`<time>${this.state.now}</time>`;
  }
}
```

For anything that does not take a signal, clean up in `ondisconnect()`.

## Do something after a render {#after-render}

From 4.6 on, `onrender()` runs after each render, the first one too. The new elements are then in the page. Here, any code can open the dialog with `state.open = true`:

```js
const state = store({ open: false });

class HelpDialog extends JodsElement {
  render() {
    return html`
      <dialog @close=${() => (state.open = false)}>
        <form method="dialog"><button>Close</button></form>
      </dialog>
    `;
  }
  onrender() {
    const dialog = this.querySelector("dialog");
    if (state.open && !dialog.open) dialog.showModal();
    if (!state.open) dialog.close();
  }
}
```

A store value you read in it renders the element again, as in `render()`. It runs often, so check first if there is something to do.

To focus a field once, after a click, you do not need it. Wait for the render in the handler:

```js
html`<button @click=${async () => {
  state.editing = true;
  await null;
  this.querySelector("input").focus();
}}>Edit</button>`;
```

This works when the field is in the same component. If it is in a child component, use `onrender()` there.

## Styling {#styling}

Components use the page's normal CSS, so your stylesheets, themes and Tailwind work. To keep a rule inside one component, use `@scope`:

```css
@scope (todo-list) {
  li { display: flex; gap: 0.5rem; }
}
```

For a widget that runs on other people's pages, use Shadow DOM. Page styles then stay out, and yours stay in:

```js
import widgetStyles from "./my-widget.css?inline"; // Vite

class MyWidget extends JodsElement {
  static shadow = true;
  static styles = widgetStyles;

  render() {
    return html`<p>Page styles do not reach me.</p>`;
  }
}
```

## Test a component {#testing}

Tests can run in Node, without a browser. `linkedom` and `jsdom` both work. Set three globals before you import the component:

```js
// counter.test.js, run with: node --test
import { parseHTML } from "linkedom";
import assert from "node:assert/strict";
import { test } from "node:test";

const { document, HTMLElement, customElements } = parseHTML(
  "<html><body></body></html>"
);
Object.assign(globalThis, { document, HTMLElement, customElements });
await import("./my-counter.js"); // after the globals exist

test("the counter counts", async () => {
  const el = document.createElement("my-counter");
  document.body.append(el);
  el.querySelector("button").click();
  await Promise.resolve(); // renders are batched into the next microtask
  assert.equal(el.querySelector("b").textContent, "1");
});
```

Use a real browser for focus, layout and animation. `linkedom` does not have them. It also cannot set `.value` on a `<select>`; `jsdom` can.

## When to use which {#when-to-use-which}

Start with `jods/html`. The others are for when size matters more.

| Choice | Total size (gzip), with your store | Use when |
| --- | ---: | --- |
| `jods/html` | **9.67 kB** | You want normal HTML. The best choice for most apps. |
| `jods/h` | **7.00 kB** | You want the smallest bundle. You write `h("b", null, text)`. It makes new elements on each render, so keep inputs, buttons and links in `build()`, or they lose focus. |
| `jods/element` | **6.75 kB** | You change the page yourself. |
| `jods/list` | **+389 B** | Extra. Keyed rows for `jods/h`, or for lists you build yourself. |

**Why do some components have `build()`?** `jods/html` updates the elements in place, so `render()` is all you need. With the other two, you keep the elements yourself: `build(root)` runs once and makes them, and `render()` runs on every change and updates them.

Do you use Lit already? Keep it: call `this.requestUpdate()` from `store.subscribe()`. See [Lit](./web-components-reference#lit).

## Compared with writing it by hand {#by-hand}

You can build custom elements with nothing but the browser. This is one `<user-card>`, both ways:

```js
// By hand
class UserCard extends HTMLElement {
  static observedAttributes = ["size"];
  #user = null;
  get user() { return this.#user; }
  set user(user) { this.#user = user; this.render(); }
  get size() { return Number(this.getAttribute("size")) || 40; }
  set size(size) { this.setAttribute("size", size); }
  attributeChangedCallback() { this.render(); }
  connectedCallback() {
    this.innerHTML = `<img alt=""> <b></b>`;
    for (const name of ["user", "size"]) {
      if (!Object.hasOwn(this, name)) continue;
      const value = this[name]; // set before define()
      delete this[name];
      this[name] = value;
    }
    this.render();
  }
  render() {
    if (!this.firstChild) return;
    this.querySelector("img").width = this.size;
    this.querySelector("img").src = this.user?.photo ?? "";
    this.querySelector("b").textContent = this.user?.name;
  }
}
customElements.define("user-card", UserCard);
```

```js
// With jods
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class UserCard extends JodsElement {
  static props = { user: null, size: 40 };
  render({ user, size }) {
    return html`
      <img alt="" width=${size} src=${user?.photo}> <b>${user?.name}</b>
    `;
  }
}
UserCard.define("user-card");
```

We wrote three components both ways (a counter, a todo list and a user card) and ran the same tests on each:

| | By hand | jods |
| --- | ---: | ---: |
| Lines of code | 227 to 252 | **93 to 109** |
| Size (gzip), all three | **1.8 kB** | 10.7 kB |
| Change one of 1,000 rows | **0.7 ms** | 3 to 6 ms |
| The same, when each row is its own element | - | **0.6 ms** |

Lines depend on how you count: by hand with or without a small base class of your own, jods with or without Prettier splitting the templates.

**What you get is less code and fewer mistakes.** jods handles these for you: user text cannot become HTML, a property set before the element exists still works, several changes give one render, and store subscriptions end when the element is removed.

**By hand is smaller and faster.** For one small widget on someone else's page, it is the better choice. It can also mirror properties to attributes, which jods does not do.

## More

- [Web Components reference](./web-components-reference): every rule, server-rendered HTML, form elements, edge cases
- [Organize your state](./complex-state-patterns) when the app grows
- [Which tool when](./performance-best-practices), on one page
