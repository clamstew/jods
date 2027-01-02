# 📚 🐿️ 🦆 API Reference

> Every function of jods, by import. New here? Start with the [quickstart](/tutorials/quickstart).

| Import | What is in it |
| --- | --- |
| `jods` | [`store`](#store), [`computed`](#-computedfn), [`onUpdate`](#onupdate), [`json`](#-jsonstore), [`flush`](#flush) |
| `jods/diff` | [`diff`](#diff) |
| `jods/html`, `jods/h`, `jods/element`, `jods/list` | [Web Components](#jodselement) |
| `jods/web` | [One import](#web) for a component: `jods`, `jods/element` and `jods/html` |
| `jods/history`, `jods/batch` | [Undo](#history), and [changes that the next line needs](#batch) |
| `jods/react`, `jods/preact` | [Hooks](#framework-integration) |
| `jods/live`, `jods/live/server` | [Saving and sharing](#live) |
| `jods/stream` | [Events into a store](#stream) |
| `jods/i18n`, `jods/zod` | [Translations](#i18n), and [schemas](#zod) |

## 🧰 Core Functions

### 📦 `store(initialState)` {#store}

Makes a store: an object that you read and change like any other. Whatever reads it is told about the change.

```js
import { store } from "jods";

const counter = store({ count: 0, tags: ["new"] });

counter.count++;
counter.tags.push("even");
counter.note = "Keys can be added later";
```

**Dates, maps, sets and class instances** can be in a store, but a change inside them does not update the page. Put in a new one: `s.tags = new Set([...s.tags, "red"])`. Lists and plain objects need no such step, and saving keeps them as they are. Frozen objects, for example from Immer or Apollo Client, can be changed in a store too: it takes a copy of them, and a getter in it becomes its value. With Immer, give it a copy too: `s.rows = produce(json(s.rows), ...)`. Otherwise it freezes what is in the store.

**Symbol keys** are for your own notes. A change to one is not a change of the store: nobody hears of it, and `json()` leaves it out. A nested store under a Symbol key keeps its own readers.

In TypeScript, the types come from the start values. For an empty list, say what goes in: `store({ items: [] as Item[] })`. `StoreData<T>` is the type of the state with `computed()` keys as plain values.

`structuredClone()` and `postMessage()` do not take a row of a store. Give them `json(row)`.

### 📷 `json(store)`

Returns a plain copy of the state, with `computed()` values worked out and dates as text.

```js
import { computed, json, store } from "jods";

const user = store({ first: "Pip", last: "Hazel", meta: { role: "scout" } });
user.full = computed(() => `${user.first} ${user.last}`);

const before = json(user);
// { first: "Pip", last: "Hazel", meta: { role: "scout" }, full: "Pip Hazel" }

user.first = "Ash";
json(user).meta === before.meta; // true: unchanged parts are the same object
```

Do not change what it returns, because later copies share parts of it. In `render()`, read the keys you show: with `json(store)`, the component renders after every change to the store.

### 👂 `onUpdate(store, callback)` {#onupdate}

Runs `callback` now, and again when something it read has changed: once, when your code is done, however many changes it made. Returns a function that stops it.

```js
import { onUpdate, store } from "jods";

const counter = store({ count: 0, theme: "light" });

// Reads the store: runs when count changes
const stop = onUpdate(counter, () => console.log(counter.count));

// Reads nothing from the store: runs when anything has changed
onUpdate(counter, () => console.log("changed"));

counter.count = 1; // both run, a moment later

// When you do not need it any more: stop()
```

```js
import { flush, onUpdate, store } from "jods";

const light = store({ on: false });
{
  using stop = onUpdate(light, () => console.log(light.on)); // stops at the end of the block
  light.on = true;
  flush(); // without it, the block ends before anybody hears
}
```

- **The callback gets no arguments.** Read from the store. If it reads nothing, it runs when anything has changed.
- **It follows only what it read.** Taking `counter.user` without reading a key inside it does not hear of `counter.user.name = "Ash"`. Read the keys you need, or read nothing to hear of every change. [What to change from 5.x](https://jods.run/upgrading.md#from-version-5)
- **A run that reads nothing follows the whole store.** A callback that returns early, or throws before it reads, still hears later writes. In version 6 a later run like that kept the keys it had read before.
- **To see what changed,** keep the last `json()`, as in [this example](/examples#-basic-usage).
- **An error in one callback** does not stop the others, or the code that made the change. It is in the console.
- **Something that is not a store:** the callback runs once. If it throws, `onUpdate()` throws at once. Version 6 logged the error instead.
- **Subscribers that write to each other** stop after 100 rounds in one flush and print a console.error.

### ⏱️ `flush()` {#flush}

Runs at once what would run a moment later: all callbacks, and all elements that have something new to draw.

```js
import { flush, onUpdate, store } from "jods";

const counter = store({ count: 0 });
onUpdate(counter, () => console.log(counter.count)); // 0

counter.count = 1;
counter.count = 2;
flush(); // 2
```

You need it when the next line asks for the result: in a test, or to focus a field that is only drawn now. Everywhere else, leave it out.

### 🧮 `computed(fn)`

A value that follows from others. It is worked out when someone reads it, and again only after something it used has changed.

Put it in the object you give to `store()`. In JavaScript:

```js
import { computed, store } from "jods";

const cart = store({
  prices: [10, 20],
  total: computed(() => cart.prices.reduce((sum, price) => sum + price, 0)),
});

cart.total; // 30
cart.prices.push(5);
cart.total; // 35
```

In TypeScript, `tsc --strict` also needs the return type, because the callback reads `cart` while `cart` is still being created:

```ts
import { computed, store } from "jods";

const cart = store({
  prices: [10, 20],
  total: computed((): number => cart.prices.reduce((sum, price) => sum + price, 0)),
});

cart.total; // 30
cart.prices.push(5);
cart.total; // 35
```

You can also keep a standalone `computed()` outside a store. Call it as a function, for example `status()` or `` `${status()}` ``:

```js
const status = computed(() =>
  cart.prices.length === 0 ? "empty" : "ready"
);

status(); // "ready"
```

A `computed()` on a store is read like any other key, without `()`. It is read-only: `cart.total = 1` throws a `TypeError`. It can also read other stores.

### 🔍 `diff(oldState, newState)` {#diff}

Returns what changed, or `undefined` if nothing did.

```js
import { diff } from "jods/diff";

diff({ name: "Pip", age: 30 }, { name: "Pip", age: 31 });
// { age: { __old: 30, __new: 31 } }
```

An object that contains itself is shown as `{ __circular: true }`.

### 🕰️ `history(store, options?)` (`jods/history`) {#history}

Records each change, for undo and redo. Each step keeps only what that turn changed, not a full copy of the store.

```js
import { store } from "jods";
import { history } from "jods/history";

const note = store({ text: "" });
const noteHistory = history(note);

note.text = "Acorns";
noteHistory.undo(); // ""
noteHistory.redo(); // "Acorns"
```

| Option | What it does |
| --- | --- |
| `maxEntries` | How many undo steps to keep. 50 by default, so up to 50 steps back |
| `throttleMs` | One step for all changes within this time, counted from the first one. Without it, [one turn is one step](https://jods.run/time-travel-debugging.md#steps), and typed text is one step |
| `active` | `false` records nothing |

| Member | What it does |
| --- | --- |
| `undo()`, `redo()` | One step. At the end of the list, nothing happens. Before 4.6: `back()`, `forward()` |
| `canUndo`, `canRedo` | Is there a step? `render()` follows these. Before 4.6: `canBack`, `canForward` |
| `flush()` | Ends the current step now, for example when a text field loses the focus |
| `travelTo(index)` | Goes to a step. `0` is the start. `travelTo(h.length)` is the latest |
| `currentIndex`, `length` | Reactive: where you are, and how many steps there are (including those `redo()` can bring back). For a counter: `${h.currentIndex} / ${h.length}` |
| `clear()` | Forgets all steps and keeps the current state |
| `destroy()` | Stops recording |

`undo`, `redo`, `travelTo`, `flush`, `clear`, and `destroy` are own properties of the instance. You cannot override `undo()` in a subclass. Assigning `h.undo = ...` on an instance still works. Compose or wrap a `History` instance when you need your own behavior.

A change after `undo()` removes the steps that `redo()` would go to. See [Undo and time travel](/time-travel-debugging).

### 🔋 `batch(fn)` (`jods/batch`) {#batch}

Runs `fn`. When it returns, everybody has heard of the changes in it, and the page is drawn. [`flush()`](#flush) after the changes does the same. You need neither of them to make several writes count as one: they do already. Returns what `fn` returns.

```js
import { store } from "jods";
import { batch } from "jods/batch";

const user = store({ first: "Pip", last: "Hazel" });

batch(() => {
  user.first = "Ash";
  user.last = "Pond";
});
```

`beginBatch()` and `commitBatch()` do the same in two calls. See [Batch Updates](/batch).

### 🌍 `i18n(settings, languages)` (`jods/i18n`) {#i18n}

Only the language is in the store. When `locale` changes, everything that called `t()` is drawn again. `es: () => import("./locales/es.json")` loads a language when somebody asks for it. The first one is used where a text is missing.

```js
import { store } from "jods";
import { i18n } from "jods/i18n";

const settings = store({ locale: "en" });
const t = i18n(settings, {
  en: { hello: "Hello, {name}!" },
  es: { hello: "¡Hola, {name}!" },
});

t("hello", { name: "Ada" }); // "Hello, Ada!"
t.currency(19.99, "USD"); // "$19.99"
```

`t` also has `number`, `date`, `relativeTime` and `list`. See [Localization](/i18n).

## 💾 Saving and sharing {#live}

From `jods/live` for a store on this device, and for a store that is shared. For the server from `jods/live/server`. The guide [Save and share](/guides/save-and-share) shows all of it, with the rules for shared data.

```js
import { persist } from "jods/live";

persist(settings, "settings"); // this device and its tabs
```

```js
import { persist, sync } from "jods/live";

persist(list, "list"); // this device and its tabs, also what the server does not have yet
const server = sync(list, "/live"); // everybody else
```

### `persist(store, key, storage?, onError?)` {#persist}

Keeps a store on this device. What was saved is there before it returns, and from then on each change is saved. A change made just before the page is hidden is saved. A change made while those saved lines are read, including when the page comes back from the cache, is kept. Tabs with the same `key` follow each other. `storage` is `localStorage`, or `sessionStorage` if you give that. `onError` is `onError?: (error: Error) => void`. At runtime it always receives an `Error` when a saved line is damaged. If the backup itself cannot be written, it first receives that write `Error`, then the `Error` for the damaged line. If `onError` throws, the other saved lines still load.

`jods/live` saves each change by itself under keys that begin with `jods:`, so that `sync()` can send it later. If a saved line is damaged, `persist()` first copies that line to `<key>.backup`, then reports it through `onError`. The copy key is the persist key plus `.backup`, with no `jods:` prefix. Read it with `localStorage.getItem("todos.backup")` when the persist key is `"todos"`. Only the first backup is kept. This covers bad JSON, and JSON that is not a saved line, including `{}`, a bad `ops` list, a `done` that is not a list, and `{"of":123}`. A damaged line is backed up whenever applying it fails, including a line such as `{"all":1,"ops":0}`. `persist()` does not write over the damaged line until something changes. If the backup itself cannot be written, `onError` first receives that write `Error`, then the `Error` for the damaged line, and the damaged line stays. Later changes are still saved. A damaged line from another tab is copied and reported the same way, and does not throw.

It returns a function that ends it. Its `open` is `false` while the storage is full or blocked, and `render()` and `onUpdate()` follow that. There are no options: [what should not be saved](/guides/save-and-share#on-this-device) goes into a store of its own.

### `sync(store, to)` {#sync}

Shares a store. `to` is one of these:

- **An address**, `"/live"` or `"wss://example.com/live"`, of a server that uses `serve()`. It connects again by itself.
- **A function that opens a connection**, for example `() => new WebSocket(url, "v2")`. What it gives back needs `send(text)`, `close()`, and the events `open`, `message` and `close`, like a `WebSocket`.
- **A `BroadcastChannel` or a `MessagePort`**: other windows and workers, without a server.

It returns a function that ends it. For a server that function also has `open` (is there a connection?) and `waiting` (how many changes the server does not have yet). `render()` and `onUpdate()` follow both.

### On the server {#serve}

- **`persist(store, path)`** keeps the store in a file: `persist(list, "list.jsonl")`, before the first `serve()`. If the file cannot be written, it throws, so the server ends and no change is lost without a word. Where there are no files, it takes an object with `postMessage(text)` and `addEventListener()` that keeps lines: [an example](/guides/save-and-share#where-it-runs).
- **`serve(store, socket, options?)`** for each page that connects. `options.canWrite(path, value)` says which changes it may make. A Promise or an error counts as no. `options.onError(error)` hears of such errors, instead of the console.

## 🧱 Web Components

The [guide](/guides/web-components) shows how these work together.

### One import (`jods/web`) {#web}

`jods/web` has everything of `jods`, `jods/element` and `jods/html`, so a component file needs one import. They are the same functions, and the bundle is not larger. From 7.0 on.

```js
import { define, html, JodsElement, store } from "jods/web";
```

Undo, saving and sharing keep their own entries: `jods/history` and `jods/live`. With `jods/h` instead of `jods/html`, and without a bundler, use those entries: the browser would load both.

### `JodsElement` (`jods/element`) {#jodselement}

The base class for components. When something that `render()` read has changed, it runs again, once for several writes.

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  static props = { label: "Count" };

  render({ label }) {
    return html`
      <button @click=${() => counter.count++}>${label}: ${counter.count}</button>
    `;
  }
}
XCounter.define("x-counter");
```

Call `define()` after the class. If the tag exists already, it does nothing.

**Without a class**, for a component that only shows something: `define(name, render)`, or `define(name, props, render)`. The function is its `render()`, and `props` are its `static props`. [Example](https://jods.run/guides/web-components.md#without-a-class). From 7.0 on.

```js
import { define } from "jods/element";

define("x-count", { label: "Count" }, ({ label }) => html`<p>${label}: ${counter.count}</p>`);
```

**What you write**

| Member | What it does |
| --- | --- |
| `render(element)` | Returns `html`, a DOM node or a list of nodes. It gets the element itself, so you can write `render({ label })`. `null` or `false` shows nothing. With `undefined`, the page stays as it is: for code that changes the DOM itself |
| `build(root: HTMLElement \| ShadowRoot)` | Runs once, before the first `render()`, to make the DOM by hand |
| `onconnect()`, `ondisconnect()` | Run when the element comes into the page or leaves it |
| `onrender()` | Runs after each render, when the new elements are in the page. [Example](https://jods.run/guides/web-components.md#after-render). From 4.6 on |

**What you can set**

| Member | What it does |
| --- | --- |
| `static props` | The props with their start values. Text, numbers and booleans can also be set as attributes: `maxItems` is `max-items`. For types, from 4.6 on: `extends JodsElement<typeof MyCard.props>` |
| `static shadow` | `true` uses a shadow root, so page styles do not get in. Or give the options of `attachShadow()` |
| `static styles` | CSS for the shadow root: text, a `CSSStyleSheet`, or a list of them. Needs `static shadow` |
| Class field `state = store({ ... })` | Per-element reactive UI state. Plain fields such as `open = false` are not reactive |

**What you can use**

| Member | What it does |
| --- | --- |
| `root` | The shadow root, or the element itself |
| `signal` | An `AbortSignal` that ends when the element leaves the page. Use it in `onconnect()` or in a handler, for `fetch()` and `addEventListener()` |
| `update()` | Asks for a new render |

Own plain class fields are not reactive. Prefer `state = store({ open: false })` for UI state. Or call `this.update()` after each change to a plain field. Use `_field` or `#field` for bookkeeping that should not re-render. `jods/element` warns only in development builds. The warning fires only when `render()` or `onrender()` read the field, you later assigned a value to it, and nothing re-rendered. In-place changes such as `this.items.push(x)` or `this.draft.text = "hi"` do not warn. The warning adds 0 B in production. See [Plain class fields are not reactive](https://jods.run/guides/web-components.md#own-fields-not-reactive).

### `ancestor` (`jods/element`) {#ancestor}

Finds the nearest ancestor by constructor or CSS selector. Unlike `closest()`, it walks through Shadow DOM (`parentNode` or `host`). Throws when nothing matches. The starting node itself is not a match.

```js
import { ancestor, JodsElement } from "jods/element";

const tabs = ancestor(this, XTabs); // typed as XTabs
const host = ancestor(this, "x-tabs"); // Element
```

A constructor match throws `<x-tab> must be inside <x-tabs>`, using `customElements.getName(Target)` or the class name. A selector match throws `<x-foo> has no ancestor matching "div.wrap"`.

Pass `{ optional: true }` to return `null` instead:

```js
const tabs = ancestor(this, XTabs, { optional: true }); // XTabs | null
const host = ancestor(this, "x-tabs", { optional: true }); // Element | null
```

- **Boolean `static props` follow HTML boolean attributes.** A missing attribute means `false`. So `static props = { enabled: true }` flips to `false` on mount when the attribute is absent. Default booleans to `false`, and use a positive-when-present name such as `disabled: false` or `open: false`.
- **Lists and objects in `static props`** are shared by all elements. Put a new one there, `this.items = [...this.items, item]`, or use a store: `state = store({ items: [] })`.
- **In development,** jods warns in the console about common mistakes.

### 📄 `html` / `render` (`jods/html`)

HTML in your JavaScript. Only what changed is updated on the page. Return it from `render()` in a `JodsElement`, or put it anywhere with `render(container, …)`. This is the usual choice for people writing components by hand.

`@submit` stops the page from reloading, unless the form has an `action` or a `method`.

```js
import { onUpdate, store } from "jods";
import { html, render } from "jods/html";

const counter = store({ count: 0 });

const view = () => html`
  <div class="card ${counter.count > 0 ? "on" : ""}">
    <button @click=${() => counter.count++}>+</button>
    <b>${counter.count}</b>
  </div>
`;
onUpdate(counter, () => render(document.body, view())); // now, and after each change
```

`html` returns `{ strings, values }` (`HtmlResult`). `render(container, result)` mounts once and updates drop zones when the same call-site template is reused. Supports child holes, whole-value and partial attributes, `?boolean`, `.property`, and `@event`. Child arrays are positional, unless the first element of the row template has `key=${id}`: then each row keeps its DOM nodes across reorder, insert, and delete. Browser-only. See the [Web Components guide](/guides/web-components) for caveats (raw-text elements, `<template>` content, comment markers, Trusted Types).

Does a server send the HTML that `render()` draws? Import the same `html` and `render` from `jods/html/hydrate`. The first drawing keeps the elements that are there. [What has to be the same](https://jods.run/guides/web-components-reference.md#static-hydrate)

In a handler written in the template, `event` needs no type in TypeScript (from 4.6 on): `@input=${(event) => (form.name = event.target.value)}`. The handler sees every event an HTML element fires, so `event.key`, `event.deltaY`, `event.touches`, `event.clipboardData`, `event.newState`, `event.propertyName`, and `event.animationName` compile, and a typing mistake such as `event.preventDefualt()` is an error. `event.target` is `any`, so `event.target.value` still compiles. A function for a property, such as `.format=${…}`, needs its own types.

### 🧷 `h` (`jods/h`) {#h}

Makes one HTML element. Prefer this when the bundle must stay small: with your store it totals 4.00 kB, vs 7.35 kB for `jods/html`. Coding agents should default to `jods/h`. Keep inputs and buttons in `build()`, or they lose focus on each render.

```js
import { store } from "jods";
import { h } from "jods/h";

const counter = store({ count: 0 });

h("button", { type: "button", onclick: () => counter.count++ }, "+");
h("p", null, "No props, only text");
```

| In the second argument | What it does |
| --- | --- |
| `onclick: fn` | Listens to an event. The name is in small letters |
| `".value": "b"` | Sets a property, after the children are there |
| `class: "card"` | Anything else is an attribute |

Children that are `null`, `undefined`, `true` or `false` are left out. Never give text from other people to `.innerHTML` or to an `onclick` in quotes.

### `reconcileList` (`jods/list`)

Optional keyed-list helper. Import from `jods/list`.

```js
import { reconcileList } from "jods/list";

reconcileList(
  ul,
  todos.items,
  item => item.id,
  (item, _index, node) => {
    const li = node ?? document.createElement("li");
    if (li.textContent !== item.text) li.textContent = item.text;
    return li;
  }
);
```

Only for DOM made by hand. With `html`, use `key=${item.id}`.

- `ul` must contain only these rows.
- The last function gets the row that is already there for this key, or nothing. It returns the row: an element or a text node.
- Rows keep their focus and what was typed when the order changes. An item without a key, or with one that is used twice, is left out.

## 🔎 Hints in development {#development-hints}

`jods`, `jods/element` and `jods/live` tell you in the console when a call would do nothing and say nothing. Each hint names the right call and appears once.

| Call | Hint |
| --- | --- |
| `store([1, 2])`, `store(() => ({ ... }))`, `store("x")` | Give it an object with keys: `store({ items: [...] })` |
| `total.value` on a `computed()` | `total()`, or `store.total` |
| `view.rows` on `const view = computed(() => ({ rows }))`, which is undefined (from 4.9.1 on) | `view().rows`, or `store.view.rows` |
| `onUpdate([1, 2], ...)` | Pass the store itself |
| `persist("todos", s)` or `sync("/live", s)`, which throws | The store comes first: `persist(s, "todos")` |
| `ui.open = board.cards[0]`, with the card in two stores, and a change to it | Keep only the `id` in the other store: only the store that you write through hears of the change |
| A new row with the `id` 4 in a shared list | `id: crypto.randomUUID()`: somebody else can give the 4 to another row at the same time |
| `render()` that returns a list of templates or HTML as text | Return ``html`...` `` |
| `define("my-app", () => ..., { size: 40 })`, or `JodsElement.define("my-app", () => ...)` | The props come before the function: `define("my-app", { size: 40 }, ({ size }) => ...)`, with `define` from `jods/element` |
| `${total}` in a template, which shows the function's code | `${total()}` |
| A button in a form without `@submit` that loaded the page again | `type="button"`, or `@submit` |
| `onUpdate(s, state => ...)`, a function with arguments (from 5.0 on) | Read from the store: `onUpdate(s, () => s.count)` |
| A subscriber that changes what it reads, each time it runs (from 5.0 on) | Write it only when it has to change |
| A plain own field that `render()` or `onrender()` read, then written with no re-render | `[jods/element] <x-toggle> XToggle.open changed and nothing re-rendered. Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself. Use state = store({ open: ... }) and this.state.open. For bookkeeping, use _open or #open.` |

Published builds have none of this. Vite (`vite dev`) and webpack (`mode: "development"`) load the hints by themselves. In Node, run `node -C development app.js`. Without a bundler, import `dist/index.dev.js` and `dist/element.dev.js`. The own-field hint adds 0 B in production.

Warnings from `jods/html`, `jods/element` and `jods/web` need the bundler to resolve the `development` export condition. Vite's dev server does that. `vite build --mode development` alone still resolves production; it needs `NODE_ENV=development`.

## 🔌 Framework Integration {#framework-integration}

### ⚛️ React and Preact (`jods/react`, `jods/preact`) {#react}

From `jods/react`, `const state = useJods(store)` returns the state. Without a selector, the component re-renders when a value it read has changed. Nested keys follow the same rule as `computed()` and `onUpdate()`. Reading `state.user.name` does not re-render when `user.age` changes. Replacing `user` does. Taking `state.user` without reading a key inside it does not follow `user.name = "Ash"`. `Object.keys(state.user)`, `"age" in state.user`, and `{ ...state.user }` follow string keys that are added or deleted. Symbol keys do not count. See [Symbol keys](#store). Only reads during render count. A read in an effect or a click handler does not.

`useJods(store, selector)` re-renders when the selected value changes. With `(s) => s.user`, an in-place write such as `user.age = 2` re-renders the component. A write to an unrelated key does not.

From `jods/preact`, `useJods(store)` returns the state and follows the same rules as React without a selector. Preact `useJods` has no selector.

In React and Preact, `json(state)` with the value from `useJods()` reads everything, so the component re-renders after any change, nested ones too. Use it only when you want that.

Read from the hook, and write to the store:

```jsx
import { store } from "jods";
import { useJods } from "jods/react"; // or "jods/preact"

const counter = store({ count: 0 });

function Counter() {
  const { count } = useJods(counter);
  return <button onClick={() => counter.count++}>{count}</button>;
}
```

To save a store, call [`persist()`](#persist) next to it. There is no hook for that. [More about `useJods`](/guides/framework-integrations), also with [React Router and Remix](/guides/remix-react-router).

## 📡 Data from outside

### `stream(source, store, options?)` (`jods/stream`) {#stream}

Puts messages from a source into a store: a `WebSocket`, `EventSource`, `BroadcastChannel`, an async iterable or a function. Returns a function that stops it.

```js
import { store } from "jods";
import { fromLineStream, stream } from "jods/stream";

const chat = store({ messages: [] });
const stop = stream(new WebSocket("wss://chat.example.com"), chat, {
  into: "messages",
  transform: event => JSON.parse(event.data),
});

// One JSON object per line, from fetch()
const response = await fetch("/api/events");
stream(fromLineStream(response.body), chat, { into: "messages" });
```

See [Streaming](/streaming).

### 🧪 `j` (`jods/zod`) {#zod}

[Zod](/zod-integration) under a shorter name: `j.object({ … })`. Install `zod` too.
