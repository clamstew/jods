# Web Components

> Build components with a jods store and no framework

# Build Web Components

A component is a class with a `render()` method, or [just a function](#without-a-class). Read a store in it, and the component updates when that value changes.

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

## Without a class {#without-a-class}

A component that only shows something can be a function. This is the same counter:

```js
import { store } from "jods";
import { define } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

define("my-counter", () => html`
  <button @click=${() => counter.count++}>+</button>
  <b>${counter.count}</b>
`);
```

With props, their first values come before the function. They work like [`static props`](#props) of a class:

```js
define("user-card", { user: null, size: 40 }, ({ user, size }) => html`
  <img width=${size} src=${user.photo} /> ${user.name}
`);
```

The function is the `render()` of the component: it gets the element, and runs again when something that it read has changed. Make the store next to it, not inside it. All elements with this name share that store.

Write a class when each element needs its own state, or for `onconnect()`, a method or a shadow root.

## State for one component or for many {#state-for-one-component-or-for-many}

A store outside the class, as above, is shared by every `<my-counter>`. For state that belongs to one element, make the store a class field. Keep the component in its own file, import what you use, and call `define()` right after the class:

```js
// own-counter.js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class OwnCounter extends JodsElement {
  state = store({ count: 0 });
  render({ state }) {
    return html`<button @click=${() => state.count++}>${state.count}</button>`;
  }
}
OwnCounter.define("own-counter");
```

`render()` gets the element, so you can take `state` from there as above, or write `this.state.count`. Two copies on one page each get their own store.

### Plain class fields are not reactive {#own-fields-not-reactive}

A field such as `open = false` is ordinary JavaScript. Writing `this.open = !this.open` changes the value and the page stays the same. Put the value in a store with `state = store({ open: false })`, then use `this.state.open` or `render({ state })`. Or call `this.update()` after that assignment when you want one manual re-render. That covers only that assignment.

For bookkeeping that should not re-render, name the field with a leading `_` or make it private with `#`: timers, cached DOM nodes, and counters you only use in tests. Examples: `_timer`, `#dialog`, `_renders`.

`jods/element` warns about this only in development builds. The warning fires only when `render()` read an own class field on a `JodsElement`, you later assigned a value to that field, and nothing re-rendered. It appears once per class and field. In-place changes do not warn. Examples are `this.items.push(x)` and `this.draft.text = "hi"`. The production build strips the hint, so it adds 0 B there. For a class `XToggle` with `open = false` on tag `x-toggle`, the console shows:

```text
[jods/element] <x-toggle> XToggle.open changed and nothing re-rendered. Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself. Use state = store({ open: ... }) and this.state.open. For bookkeeping, use _open or #open.
```

See [Hints in development](https://jods.run/api-reference.md#development-hints).

Two copies of a widget on one page need their own store. For a widget with child components, keep the store on the parent. `this.closest("x-tabs")` cannot see through a shadow root. Use `ancestor()` from `jods/element` to find the parent across Shadow DOM. Prefer the parent class (`ancestor(this, XTabs)`), not a string tag. `ancestor()` throws when no parent matches. Pass `{ optional: true }` to get `null` instead. In 6.0, `ancestor()` walks assigned `<slot>` nodes (`n.assignedSlot || n.parentNode || n.host`), so a slotted child finds a wrapper around `<slot>` inside an open shadow root. For the full decision table (props, module stores, Lit), see [Where should state live?](https://jods.run/where-state-lives.md).

```js
// x-tabs.ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

export class XTabs extends JodsElement {
  static shadow = true;
  tabs = store({ active: "a" });
  render() {
    return html`<slot></slot>`;
  }
}
XTabs.define("x-tabs");
```

```js
// x-tab.ts
import { ancestor, JodsElement } from "jods/element";
import { html } from "jods/html";
import { XTabs } from "./x-tabs";

class XTab extends JodsElement {
  static shadow = true;
  static props = { name: "" };
  render({ name }) {
    const { tabs } = ancestor(this, XTabs);
    return html`<button ?data-active=${tabs.active === name} @click=${() => { tabs.active = name; }}><slot></slot></button>`;
  }
}
XTab.define("x-tab");
```

## Write markup

Inside `` html`...` ``:

| You write | It does |
| --- | --- |
| `${value}` | Shows text, a node, another template or a list. `null`, `false` and `""` show nothing, but `0` shows. |
| `@click=${fn}` | Listens for an event |
| `.value=${text}` | Sets a property. Use it for inputs, objects and lists. |
| `class="card ${size}"` | Sets an attribute |
| `?disabled=${busy}` | Adds or removes an attribute |
| `key=${id}` | On a list row: keeps the row's elements when the list changes order |

To show only a list, put it in a template: return `` html`${rows}` ``. To show something only if it is there, write `` ${user.note && html`<p>${user.note}</p>`} ``. With a number, compare: `count > 0 && …`, or the page shows `0`.

**A part without its own state can be a function.** It renders together with the component that calls it. Make it an element when it has its own state, or is a row in a [large, busy list](https://jods.run/guides/performance-best-practices.md#rows).

```js
const priceTag = price => html`<b>${price} €</b>`;
html`<p>Total: ${priceTag(cart.total)}</p>`;
```

Text is always shown as text, so user input cannot add HTML. To show HTML that you trust, such as your own rendered Markdown, set the property: `` html`<div .innerHTML=${article.html}></div>` ``. Text from other people must first go through a cleaner such as [DOMPurify](https://github.com/cure53/DOMPurify).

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

In TypeScript, name the props once more after `extends` (from 4.6 on). `this.size`, `render()` and `card.size = 64` from other code are then checked:

```ts
class UserCard extends JodsElement<typeof UserCard.props> {
  static props = { user: null as User | null, size: 40 };
  render({ user, size }: UserCard) {
    return html`<img width=${size} src=${user?.photo} /> ${user?.name}`;
  }
}
```

Objects, lists and functions go in with a dot: `.user=${...}`. Text, numbers and switches can also be plain attributes. Change a list from a store directly: `this.items.push(x)`. If you assign a new one, `this.items = [...]`, the store does not get it.

### Do props go into state? {#props-or-state}

Usually not. Pass the object from the store itself, and change it right there. Everyone who shows it updates:

```js
class TodoRow extends JodsElement {
  static props = { todo: null };
  render({ todo }) {
    return html`
      <button @click=${() => todo.done = !todo.done}>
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

**A form with a Save button needs no copy either.** The input keeps what someone types until they save:

```js
class TodoEdit extends JodsElement {
  static props = { todo: null };
  render({ todo }) {
    const save = event => {
      todo.text = event.target.elements.text.value;
      event.target.reset();
    };
    return html`
      <form @submit=${save}>
        <input name="text" value=${todo.text} />
        <button>Save</button>
      </form>
    `;
  }
}
TodoEdit.define("todo-edit");
```

`value=` is only the start value, so a render does not replace typed text. `reset()` after saving matters when you change the text first, for example with `trim()`: without it, the field no longer shows later changes from the store. Before 5.0, it always matters.

Give the element a `key`, so typed text stays with its item, in a list and also when one place shows first one item, then another:

```js
html`${list.todos.map(todo => html`<todo-edit key=${todo.id} .todo=${todo}></todo-edit>`)}`;
html`<main><todo-edit key=${todo.id} .todo=${todo}></todo-edit></main>`;
```

Without the `key`, text typed for the first item is saved into the second. Before 5.0, a `key` inside other markup does nothing: write `` <main>${html`<todo-edit key=…></todo-edit>`}</main> `` there.

### Tell the page that something happened {#events}

Often you can change the store, and everyone sees it. For an element that others use without your store, send an event:

```js
class ColorPick extends JodsElement {
  pick(color) {
    this.dispatchEvent(new CustomEvent("pick", { detail: color, bubbles: true }));
  }
  render() {
    return html`<button @click=${() => this.pick("red")}>Red</button>`;
  }
}
ColorPick.define("color-pick");

// in another component
html`<color-pick @pick=${e => theme.color = e.detail}></color-pick>`;
```

Outside jods, `element.addEventListener("pick", …)` hears it too. If the element is inside a shadow root, add `composed: true`, so that the event gets out of it.

## Lists and inputs {#lists-and-inputs}

```js
const todos = store({ items: [{ id: 1, text: "Try jods", done: false }], draft: "" });

function add() {
  todos.items.push({ id: Date.now(), text: todos.draft, done: false });
  todos.draft = "";
}

class TodoList extends JodsElement {
  render() {
    return html`
      <form @submit=${add}>
        <input .value=${todos.draft} @input=${event => todos.draft = event.target.value} />
      </form>
      <ul>
        ${todos.items.map(
          item => html`<li key=${item.id}>
            <input type="checkbox" .checked=${item.done} @change=${() => item.done = !item.done} />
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

**A component is also an HTML element,** and each element already has methods such as `remove()`, `append()` and `closest()`. So call yours `removeItem()`, not `remove()`.

### Fields you read only on submit {#form-fields}

`.value=` sets the field on each render. While the field has focus, text that parses to the same number (`1.`, `1.0`) stays, and so does an unfinished entry like `-` when the store holds NaN. A different number, or any non-number value, is written as usual. There are a few exceptions while the field has focus. A number field that shows `-` can keep it when another part of the app sets the store to 0. A text field keeps typed text that is not a number, such as `abc`, while the store is `NaN`. A text field that contains only spaces keeps them while the store is `0`. Blurring the field writes nothing. The next render after the field loses focus shows the store value. If the store does not follow with `@input` or `@change`, the next render puts the old value back, and a `<select>` jumps to its old choice. In a `<select multiple>`, each option has its own: `<option .selected=${s.tags.includes(tag)}>`, and `@change` takes `Array.from(event.target.selectedOptions, (o) => o.value)`.

**A write that changes nothing renders nothing.** With `s.count = Math.min(10, event.target.valueAsNumber)` and 10 in the store already, the field keeps the 500 that somebody typed. Write `event.target.value = s.count` after it.

For a form with a Save button, set only the start value, with `value=` and `?selected=`, and read the fields on submit. Then the form can also show other things that change:

```js
function save(event) {
  Object.assign(settings, Object.fromEntries(new FormData(event.target)));
  event.target.reset();
}

class SettingsForm extends JodsElement {
  render() {
    return html`
      <form @submit=${save}>
        <input name="name" value=${settings.name} />
        <select name="size">
          ${["small", "large"].map(
            size => html`<option ?selected=${size === settings.size}>${size}</option>`
          )}
        </select>
        <button>Save</button>
      </form>
    `;
  }
}
SettingsForm.define("settings-form");
```

`FormData` takes each field that has a `name`, as text, so convert numbers yourself. A checkbox that is off is missing: add `settings.news = event.target.elements.news.checked`. `value=` works on a `<textarea>` too. Before 5.0, use `.defaultValue=` there.

`reset()` after saving lets the fields follow the store again. It also removes the text in fields you did not save.

Browsers ignore `autofocus` when something on the page already has the focus. To focus a field that has just appeared, see [Do something after a render](#after-render).

## Start and stop other things

Use `onconnect()` for timers, page events and requests. Pass `this.signal`, and they stop when the element is removed:

```js
const clock = store({ now: "" });
const tick = () => clock.now = new Date().toLocaleTimeString();

class LiveClock extends JodsElement {
  onconnect() {
    tick();
    const timer = setInterval(tick, 1000);
    this.signal.addEventListener("abort", () => clearInterval(timer));
    window.addEventListener("focus", tick, { signal: this.signal });
  }
  render() {
    return html`<time>${clock.now}</time>`;
  }
}
LiveClock.define("live-clock");
```

For anything that does not take a signal, clean up when it ends, as for the timer here. `ondisconnect()` works too.

**Keyboard shortcuts** should not run while someone types. Start the handler with `if (event.composedPath()[0].closest("input, textarea, select, [contenteditable]")) return;` With `event.target`, you miss a field in a shadow root: it is then the element around the field.

## Do something after a render {#after-render}

From 4.6 on, `onrender()` runs after each render. Use it when you need the real elements, for example to open a `<dialog>`. Any code can open this one with `state.open = true`:

```js
const state = store({ open: false });

class HelpDialog extends JodsElement {
  render() {
    return html`
      <dialog @cancel=${() => state.open = false}>
        <button @click=${() => state.open = false}>Close</button>
      </dialog>
    `;
  }
  onrender() {
    const dialog = this.querySelector("dialog");
    if (state.open && !dialog.open) dialog.showModal();
    if (!state.open) dialog.close();
  }
}
HelpDialog.define("help-dialog");
```

A store value you read in it renders the element again, as in `render()`. It runs often, so check first if there is something to do.

Do not make it `async`. Store values read after an `await` are not tracked, errors are not logged, and a store write after an `await` on every call can freeze the page.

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

For a widget that runs on other people's pages, use Shadow DOM. Page styles then stay out, and yours stay in. Your reset stays out too, so repeat it in these styles: `*, ::before, ::after { box-sizing: border-box; }`.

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

Tests can run in Node, without a browser. `linkedom` and `jsdom` both work. Set the globals before you import the component.

With `linkedom`, set three globals:

```js
// counter.test.js, run with: node --test
import { parseHTML } from "linkedom";
import assert from "node:assert/strict";
import { test } from "node:test";
import { flush } from "jods";

const { document, HTMLElement, customElements } = parseHTML(
  "<html><body></body></html>"
);
Object.assign(globalThis, { document, HTMLElement, customElements });
await import("./my-counter.js"); // after the globals exist

test("the counter counts", () => {
  const el = document.createElement("my-counter");
  document.body.append(el);
  el.querySelector("button").click();
  flush(); // draws what the click has changed
  assert.equal(el.querySelector("b").textContent, "1");
});
```

With `jsdom`, also set `AbortController` and `AbortSignal` from the same window. Otherwise `window.addEventListener(..., { signal: this.signal })` in `onconnect()` throws a `TypeError`, because Node's `AbortSignal` is from another realm:

```js
import { JSDOM } from "jsdom";

const { window } = new JSDOM("<!doctype html><html><body></body></html>");
Object.assign(globalThis, {
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  customElements: window.customElements,
  AbortController: window.AbortController,
  AbortSignal: window.AbortSignal,
});
```

To see jods's development warnings in Node tests, run `node -C development --test`. Plain `node --test` loads production exports even when `NODE_ENV=development`.

Use a real browser for focus, layout and animation. `linkedom` does not have them. `linkedom` also throws a `TypeError` on `<select .value=...>` and aborts the component's render, so controlled `<select>` tests need `jsdom` or a real browser.

## When to use which {#when-to-use-which}

Start with `jods/html`. The others are for when size matters more.

| Choice | Total size (gzip), with your store | Use when |
| --- | ---: | --- |
| `jods/html` | **7.35 kB** | You want normal HTML. The best choice for most apps. |
| `jods/h` | **4.00 kB** | You want the smallest bundle. You write `h("b", null, text)`. It makes new elements on each render, so keep inputs, buttons and links in `build()`, or they lose focus. |
| `jods/element` | **3.73 kB** | You change the page yourself. |
| `jods/list` | **+711 B** | Extra. Keyed rows for `jods/h`, or for lists you build yourself. |

**Why do some components have `build()`?** `jods/html` updates the elements in place, so `render()` is all you need. With the other two, you keep the elements yourself: `build(root)` runs once and makes them, and `render()` runs on every change and updates them.

Do you use Lit already? Keep it: call `this.requestUpdate()` in `onUpdate()`. See [Lit](https://jods.run/guides/web-components-reference.md#lit).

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
| Size (gzip), all three | **1.8 kB** | 7.73 kB |
| Change one of 1,000 rows | **0.7 ms** | 3 to 6 ms |
| The same, when each row is its own element | - | **0.6 ms** |

Lines depend on how you count: by hand with or without a small base class of your own, jods with or without Prettier splitting the templates.

**What you get is less code and fewer mistakes.** jods handles these for you: user text cannot become HTML, a property set before the element exists still works, several changes give one render, and store subscriptions end when the element is removed.

**By hand is smaller and faster.** For one small widget on someone else's page, it is the better choice. It can also mirror properties to attributes, which jods does not do.

## Nothing shows up? {#nothing-shows}

1. Is the file imported? `import "./user-card.js"` must run on the page.
2. Is `UserCard.define("user-card")` there, after the class? The name needs a hyphen, and must be the one in your HTML.
3. Does `render()` return the template? `return` followed by a line break returns nothing.
4. Does the console show an error, for example because data is still `null`? Write `user?.name`, or show something else until it is there.

## Compared with other libraries {#compared-with-other-libraries}

These libraries build on browser primitives: Custom Elements, Shadow DOM, DOM events, templates and slots, and lifecycle callbacks. They add reactive state and declarative rendering. jods does the same. jods centers on a shared plain-object store. It lives outside the element, and React and Preact can also read and write it.

Lit's reactive properties belong to each element. `@lit/context` can pass data down a tree. With jods, several elements, plus React or Preact, share one `store()` the way a React app shares state.

jods also uses plain object syntax. You write `state.count++` and `state.user.name = "x"`. Signal libraries usually wrap values: Preact signals use `.value`, `@lit-labs/signals` uses `.get()` and `.set()`, and Solid signals use function calls. Like signals, jods tracks what each `render()` reads, without that wrapper syntax. Only elements that read a changed key re-render. `jods/html` then updates only the changed parts.

Sizes below are minified + gzip from [Comparison](https://jods.run/comparison.md#web-components). Prefer `jods/html` first, then `jods/h`, then plain `jods/element`. Every jods size includes a full `store()`. The other sizes in the table include no shared store. That leaves out the Hybrids `store` and `@stencil/store`. For more on the trade-offs, see [Why jods for Web Components](https://jods.run/guides/why-jods-web-components.md).

| Library | Programming model | Rendering | Shared store | State syntax | Size |
| --- | --- | --- | --- | --- | --- |
| jods | class + `render()` | no VDOM with `jods/html` | first-class `store()` | plain object | 7.35 kB with `jods/html` |
| [Lit](https://lit.dev) | class + `render()` | no VDOM | bring your own, or `@lit/context` | element props | 5.75 kB |
| [FAST Element](https://www.fast.design) | class + template | no VDOM | observables | element fields | 14.98 kB |
| [Hybrids](https://hybrids.js.org) | plain object + `define` | no VDOM | built-in `store` | descriptors | 10.10 kB |
| [Atomico](https://atomico.gitbook.io) | function + hooks | VDOM | props / hooks | `useProp` | 4.21 kB |
| [Stencil](https://stenciljs.com) | class + JSX | runtime VDOM | optional `@stencil/store` | `@State` | 4.20 kB |
| [Lume Element](https://github.com/lume/element) | class + template | no VDOM | signals | `@signal` fields | 17.88 kB |
| [Web Component Base](https://webcomponent.io) | class + `template` | VDOM with `html` | bring your own | `this.props` | not listed |

`store` + `jods/element` is 3.73 kB without templates. Lit 3.3.3 is 5.75 kB for `LitElement` + `html`, with no shared store in that figure. Hybrids with its `store` is 16.36 kB. Lume's size includes `solid-js/html`. Stencil's size is a compiled counter without `@stencil/store`.

Lit and FAST lead on ecosystem size, maturity, SSR tooling and component catalogs. Stencil offers a compiler-first workflow. It can generate wrappers for React, Vue and Angular. jods is younger. It focuses on a shared plain-object store with no build step.

```js
// jods: shared plain object
state.count++;
state.user.name = "Ada";

// Preact signals
count.value++;

// @lit-labs/signals
count.set(count.get() + 1);

// Solid signals, also used by Lume
setCount(count() + 1);
```

### Frameworks that output custom elements {#frameworks-that-output-custom-elements}

Svelte, Vue, Solid and Angular can compile or wrap components as custom elements. They are full frameworks first. React consumes custom elements, and keeps its own component model.

| Framework | Custom element path |
| --- | --- |
| [Svelte](https://svelte.dev/docs/svelte/custom-elements) | `customElement` in `<svelte:options>` |
| [Vue](https://vuejs.org/guide/extras/web-components#building-custom-elements-with-vue) | `defineCustomElement` |
| [Solid](https://www.npmjs.com/package/solid-element) | `solid-element` |
| [Angular](https://angular.dev/guide/elements) | `@angular/elements` |
| [React](https://react.dev/blog/2024/12/05/react-19#support-for-custom-elements) | React 19+ consumes custom elements; no built-in custom element output |

The same jods `store()` also works from React and Preact with `useJods()`, so you can move one component at a time.

## More

- [Why jods for Web Components](https://jods.run/guides/why-jods-web-components.md)
- [Comparison of Web Components libraries](https://jods.run/comparison.md#web-components)
- [Web Components reference](https://jods.run/guides/web-components-reference.md): every rule, server-rendered HTML, form elements, edge cases
- [Organize your state](https://jods.run/guides/complex-state-patterns.md) when the app grows
- [Which tool when](https://jods.run/guides/performance-best-practices.md), on one page
