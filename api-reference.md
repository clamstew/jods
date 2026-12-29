# 📚 🐿️ 🦆 API Reference

> Every function of jods, by import. New here? Start with the [quickstart](/tutorials/quickstart).

| Import | What is in it |
| --- | --- |
| `jods` | [`store`](#store), [`computed`](#-computedfn), [`onUpdate`](#onupdate), [`json`](#-jsonstore) |
| `jods/diff` | [`diff`](#diff) |
| `jods/html`, `jods/h`, `jods/element`, `jods/list` | [Web Components](#jodselement) |
| `jods/history`, `jods/batch` | [Undo](#history), and [several writes as one](#batch) |
| `jods/persist`, `jods/persist/local`, `/session`, `/indexeddb` | [Saving](#persist) |
| `jods/react`, `jods/preact` | [Hooks](#framework-integration) |
| `jods/sync`, `jods/stream` | [Sharing](#sync), and [events into a store](#stream) |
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

**Dates, maps, sets and class instances** can be in a store, but a change inside them does not update the page. Put in a new one: `s.tags = new Set([...s.tags, "red"])`. Lists and plain objects need no such step, and [survive saving](/state-persistence#what-is-saved) better.

**Symbol keys.** jods does not track a value read under a Symbol key.

- `computed()`, `onUpdate()`, and `useJods()` without a selector do not track these values. jods state is meant to be plain JSON-serializable data, and Symbol keys cannot be serialized.
- Nested objects follow the same rules for Symbol keys.

There are exceptions.

- `Object.keys()`, `in`, and a spread still notice when a Symbol key is added or deleted.
- Code that follows the whole store, for example with `getState()`, notices every write to a Symbol key.
- `onUpdate()` and `useJods()` follow the whole store too when all they read is a top-level Symbol key.
- A React selector that returns the value under a Symbol key also re-renders when that value changes.

A plain object stored under a Symbol key stays raw. jods does not wrap it in a proxy, so changing its properties wakes nothing.

Two more methods are on the store:

| Method | What it does |
| --- | --- |
| `subscribe(fn, { skipInitialCall? })` | The same as [`onUpdate`](#onupdate). With `skipInitialCall: true`, `fn` does not run at the start. The function it returns has `Symbol.dispose`, so `using stop = store.subscribe(...)` unsubscribes at the end of the block |
| `getState()` | The state object itself, with `computed()` keys and getters as functions. You mostly want [`json(store)`](#-jsonstore) |

In TypeScript, the types come from the start values. For an empty list, say what goes in: `store({ items: [] as Item[] })`. `StoreData<T>` is the type of the state with `computed()` keys as plain values.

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

Runs `callback` now, and again after each change to something it read. Returns a function that stops it. That function also has `Symbol.dispose`, so `using stop = onUpdate(...)` stops it at the end of the block.

```js
import { onUpdate, store } from "jods";

const counter = store({ count: 0, theme: "light" });

// Reads the store: runs when count changes
const stop = onUpdate(counter, () => console.log(counter.count));

// Reads nothing from the store: runs after every change
onUpdate(counter, () => console.log("changed"));

counter.count = 1;
stop();
```

```js
import { onUpdate, store } from "jods";

const light = store({ on: false });
{
  using stop = onUpdate(light, () => console.log(light.on));
  light.on = true;
}
```

- **The callback gets no arguments.** Read from the store. If it reads nothing, it runs after every change.
- **It follows only what it read.** Taking `counter.user` without reading a key inside it does not hear of `counter.user.name = "Ash"`. Read the keys you need, or read nothing to hear of every change. [What to change from 5.x](https://jods.run/upgrading.md#from-version-5)
- **To see what changed,** keep the last `json()`, as in [this example](/examples#-basic-usage).
- **An error in one callback** does not stop the others. It is thrown afterwards, at the line that made the change.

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
| `canUndo`, `canRedo` | Is there a step? Already true right after a write if you read them in the same turn. `render()` follows these in the microtask that seals the step. Before 4.6: `canBack`, `canForward` |
| `flush()` | Ends the current step now, for example when a text field loses the focus |
| `travelTo(index)` | Goes to a step. `0` is the start. `travelTo(h.length)` is the latest |
| `currentIndex`, `length` | Reactive: where you are, and how many steps there are (including those `redo()` can bring back). For a counter: `${h.currentIndex} / ${h.length}` |
| `clear()` | Forgets all steps and keeps the current state |
| `destroy()` | Stops recording |

`undo`, `redo`, `travelTo`, `flush`, `clear`, and `destroy` are own properties of the instance. You cannot override `undo()` in a subclass. Assigning `h.undo = ...` on an instance still works. Compose or wrap a `History` instance when you need your own behavior.

A change after `undo()` removes the steps that `redo()` would go to. See [Undo and time travel](/time-travel-debugging).

### 🔋 `batch(store, fn)` (`jods/batch`) {#batch}

Holds store subscriber calls until the callback returns, so `onUpdate` callbacks run once. History already records one undo step per turn; use `history(store, { throttleMs })` to group writes across turns. Returns what `fn` returns.

```js
import { store } from "jods";
import { batch } from "jods/batch";

const user = store({ first: "Pip", last: "Hazel" });

batch(user, () => {
  user.first = "Ash";
  user.last = "Pond";
});
```

`beginBatch(store)` and `commitBatch()` do the same in two calls. See [Batch Updates](/batch).

### 🌍 `i18n(state)` (`jods/i18n`) {#i18n}

Translations from a store. When `locale` changes, everything that called `t()` updates. You can add a locale to `messages` later (for example after `await import("./locales/es.json")`) and then set `locale`; see [Localization](/i18n) for the lazy JSON pattern.

```js
import { store } from "jods";
import { i18n } from "jods/i18n";

const i18nStore = store({
  locale: "en",
  fallback: "en",
  messages: {
    en: { hello: "Hello, {name}!" },
    es: { hello: "¡Hola, {name}!" },
  },
});
const t = i18n(i18nStore);

t("hello", { name: "Ada" }); // "Hello, Ada!"
t.currency(19.99, "USD"); // "$19.99"
```

`t` also has `number`, `date`, `relativeTime` and `list`. See [Localization](/i18n).

## 💾 Saving {#persist}

[Which one do I need?](/state-persistence#which-one) shows the differences in one table.

### `persist(store, keyOrOptions?)` (`jods/persist/local`, `jods/persist/session`) {#persist-local}

Loads the store from `localStorage` or `sessionStorage`, and saves after every change. Returns a function that saves a waiting change and stops.

```js
import { store } from "jods";
import { persist } from "jods/persist/local";

const settings = store({ theme: "light", fontSize: 16 });
persist(settings, "app-settings");
// or with options:
// persist(settings, "app-settings", { exclude: ["fontSize"] });
```

| Option | Type | What it does |
| --- | --- | --- |
| `key` | `string` | The name in the storage, if you give only options. `"jods"` by default |
| `include`, `exclude` | `string[]` | Top-level keys to save, or to leave out |
| `version`, `migrate` | `string` or `number`, `(old) => next` | `migrate` runs when the saved version is another one |
| `debounceMs` | `number` | Wait this long after the last change. 100 by default, 0 saves at once |
| `validate` | `(saved) => boolean` | Only `jods/persist/local`: `false` or an error [loads nothing](/state-persistence#validate-local) |
| `onError` | `(error) => void` | A save failed, for example because the storage is [full](/state-persistence#error-handling), or `migrate` threw. `jods/persist/local` from 4.8 on, the other two from 4.9 on |

Saved objects are [merged into your start value](/state-persistence#merge). Without storage, for example on a server, it does nothing.

### `persist(store, keyOrOptions?)` (`jods/persist/indexeddb`) {#persist-indexeddb}

The same for IndexedDB. It returns a promise: wait for it before you change the store.

```js
import { store } from "jods";
import { persist } from "jods/persist/indexeddb";

const notes = store({ list: [] });
const stop = await persist(notes, "notes", { dbName: "my-app" });
```

It has the options above, except `validate`, and two more:

| Option | Type | What it does |
| --- | --- | --- |
| `dbName` | `string` | The database. `"jods"` by default |
| `storeName` | `string` | The object store in it. `"persist"` by default. It is made when it is missing |

**Returns:** a promise of the function that saves a waiting change, stops, and closes the database.

### `persist(storage, store, options?)` (`jods/persist`) {#persist-full}

The full version, for any [storage](/storage-adapters), several stores in one key, nested keys and an error callback. **Here the storage comes first.**

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { filter } from "jods/persist/filter";

const settings = store({ theme: "light", token: "" });

const stop = persist(localStorage, settings, {
  key: "app-settings",
  filter: filter({ sensitiveKeys: ["token"] }),
  onError: (error, operation) => console.error(operation, error),
});
```

[All options](/state-persistence#configuration-options) are on the State Persistence page. With an async storage, it returns a promise.

| Helper | What it does |
| --- | --- |
| `getPersisted(storage, key)` | Returns the saved data, and changes no store |
| `clearPersisted(storage, key)` | Removes the saved data and its backups |
| `isPersisted(store)` | Is this store being saved? |
| `isPersistAvailable(storage)` | Can this storage be written to? |

## 🧱 Web Components

The [guide](/guides/web-components) shows how these work together.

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
| `static hydrate` | `true` adopts matching server HTML on connect when `html` comes from `jods/html/hydrate`, attaches template events, and patches those nodes in place. [When to use it](https://jods.run/guides/web-components-reference.md#static-hydrate) |
| `store`, `stores` | Stores to follow, for code that `render()` does not see. Rarely needed |
| Class field `state = store({ ... })` | Per-element reactive UI state. Plain fields such as `open = false` are not reactive |

**What you can use**

| Member | What it does |
| --- | --- |
| `root` | The shadow root, or the element itself |
| `signal` | An `AbortSignal` that ends when the element leaves the page. Use it in `onconnect()` or in a handler, for `fetch()` and `addEventListener()` |
| `update()` | Asks for a new render |

Own plain class fields are not reactive. Prefer `state = store({ open: false })` for UI state, or call `this.update()` after that assignment when you want one manual re-render. That covers only that assignment. Use `_field` or `#field` for bookkeeping that should not re-render. `jods/element` warns only in development builds. The warning fires only when `render()` or `onrender()` read the field, you later assigned a value to it, and nothing re-rendered. In-place changes such as `this.items.push(x)` or `this.draft.text = "hi"` do not warn. The warning adds 0 B in production. See [Plain class fields are not reactive](https://jods.run/guides/web-components.md#own-fields-not-reactive).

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
import { html, render } from "jods/html";

const view = () => html`
  <div class="card ${counter.count > 0 ? "on" : ""}">
    <button @click=${() => counter.count++}>+</button>
    <b>${counter.count}</b>
  </div>
`;
render(document.body, view());
```

`html` returns `{ strings, values }` (`HtmlResult`). `render(container, result)` mounts once and updates drop zones when the same call-site template is reused. Supports child holes, whole-value and partial attributes, `?boolean`, `.property`, and `@event`. Child arrays are positional, unless the first element of the row template has `key=${id}`: then each row keeps its DOM nodes across reorder, insert, and delete. Browser-only. See the [Web Components guide](/guides/web-components) for caveats (raw-text elements, `<template>` content, comment markers, Trusted Types).

For `static hydrate = true`, import the same `html` and `render` from `jods/html/hydrate`. That entry can adopt matching server HTML. `jods/html` stays the default for apps that do not hydrate.

In a handler written in the template, `event` needs no type in TypeScript (from 4.6 on): `@input=${(event) => (form.name = event.target.value)}`. What you read from the event is not checked, unless you give it a type: `(event: KeyboardEvent) => …`. A function for a property, such as `.format=${…}`, needs its own types.

### 🧷 `h` (`jods/h`) {#h}

Makes one HTML element. Prefer this when the bundle must stay small: with your store it totals 5.15 kB, vs 8.33 kB for `jods/html`. Coding agents should default to `jods/h`. Keep inputs and buttons in `build()`, or they lose focus on each render.

```js
import { h } from "jods/h";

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

From 4.6 on, `jods`, `jods/element` and `jods/persist/local` tell you in the console when a call would do nothing and say nothing. Each hint names the right call and appears once.

| Call | Hint |
| --- | --- |
| `store([1, 2])`, `store(() => ({ ... }))`, `store("x")` | Give it an object with keys: `store({ items: [...] })` |
| `total.value` on a `computed()` | `total()`, or `store.total` |
| `view.rows` on `const view = computed(() => ({ rows }))`, which is undefined (from 4.9.1 on) | `view().rows`, or `store.view.rows` |
| `onUpdate(s.items, ...)` | Pass the store itself |
| `persist("todos", s)` from `jods/persist/local`, which throws | `persist(s, "todos")` |
| `persist(localStorage, [a, b])`, when both stores have a key with different values (from 4.9 on) | Another name for the key in one store, or one `persist()` for each store, with its own `key` |
| `render()` that returns a list of templates or HTML as text | Return ``html`...` `` |
| `define("my-app", () => ...)` | A class: `class MyApp extends JodsElement` |
| `${total}` in a template, which shows the function's code | `${total()}` |
| A button in a form without `@submit` that loaded the page again | `type="button"`, or `@submit` |
| `onUpdate(s, state => ...)`, a function with arguments (from 5.0 on) | Read from the store: `onUpdate(s, () => s.count)` |
| A subscriber that changes what it reads, each time it runs (from 5.0 on) | Write it only when it has to change |
| A plain own field that `render()` or `onrender()` read, then written with no re-render | `[jods/element] <x-toggle> XToggle.open changed and nothing re-rendered. Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself. Use state = store({ open: ... }) and this.state.open. For bookkeeping, use _open or #open.` |

Published builds have none of this. Vite (`vite dev`) and webpack (`mode: "development"`) load the hints by themselves. In Node, run `node -C development app.js`. Without a bundler, import `dist/index.dev.js` and `dist/element.dev.js`. The own-field hint adds 0 B in production.

## 🔌 Framework Integration {#framework-integration}

### ⚛️ React and Preact (`jods/react`, `jods/preact`) {#react}

From `jods/react`, `const state = useJods(store)` returns the state. Without a selector, the component re-renders when a value it read has changed. Nested keys follow the same rule as `computed()` and `onUpdate()`. Reading `state.user.name` does not re-render when `user.age` changes. Replacing `user` does. Taking `state.user` without reading a key inside it does not follow `user.name = "Ash"`. `Object.keys(state.user)`, `"age" in state.user`, and `{ ...state.user }` follow keys that are added or deleted. Adding or deleting a Symbol key counts too, although jods does not track [values under Symbol keys](#store). Only reads during render count. A read in an effect or a click handler does not.

`useJods(store, selector)` re-renders when the selected value changes. With `(s) => s.user`, an in-place write such as `user.age = 2` re-renders the component. A write to an unrelated key does not.

From `jods/preact`, `useJods(store)` returns the state and follows the same rules as React without a selector. Preact `useJods` has no selector.

In React and Preact, calling `state.getState()` during render re-renders the component after any write, nested ones too. Use this only when you want a re-render on every change. Call it on the value from `useJods()`. `JSON.stringify(state)` re-renders on the same changes, but it is slower on large stores. `state.getState()` type-checks, so use `getState()` in TypeScript too.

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

`usePersist(storage, store, options?)` starts the full [`persist()`](#persist-full) after the first render and returns `{ isLoading, error, clear }`. See [React and Preact](/state-persistence#framework-integration), and [more about both hooks](/guides/framework-integrations). In [React Router and Remix](/guides/remix-react-router) you use the same two.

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

### 🔄 `sync(socket, store, options?)` (`jods/sync`) {#sync}

Keeps a store the same in several tabs or on several computers. See [Sync a store](/sync/framework-integration) and [its options](/sync/api-reference). When two people edit the same field or text at once, or edit offline and reconnect, see [Yjs + Jods](/guides/yjs-crdt).

### 🧪 `j` (`jods/zod`) {#zod}

[Zod](/zod-integration) under a shorter name: `j.object({ … })`. Install `zod` too.
