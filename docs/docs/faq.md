---
title: Questions and Answers
description: Short answers to the questions people and coding agents ask when they build with jods
---

# ❓ Questions and Answers

Each answer stands alone, so you can read only the one you need. Something missing? [Ask here](https://github.com/clamstew/jods/issues/426).

In the examples, `form`, `todos` and so on are stores made with `store({ ... })`. `html` comes from `jods/html`.

## Why does it not work? {#why}

### Why does my element show nothing at all? {#nothing-shows}

Usually the file is not imported, `define()` is missing or its name has no hyphen, `render()` returns nothing, or it fails on data that is not there yet. Check the [four causes](./guides/web-components#nothing-shows), and look in the console: in development, jods [names some mistakes](./api-reference#development-hints) there.

### I pushed an item or changed a value, and the page did not change. Why? {#no-update}

You probably changed something that is not the store:

- **A copy:** `json(store)`, `[...store.items]` and `store.items.filter(...)` return new lists. Change `store.items` itself.
- **The object you put in:** after `store.items.push(item)`, change `store.items.at(-1).done`, not `item.done`.
- **A list in `static props` that is not from a store:** assign a new one, `card.items = [...card.items, x]`. For a list from a store, use `card.items.push(x)`.
- **A `Date`, `Map`, `Set` or class instance:** put in a new one.
- **In React:** write to the store, not to what `useJods()` returned. [More](./guides/framework-integrations#troubleshooting)

### I took a value out into a variable, and now it never changes. Why? {#variable-never-changes}

A text, number or boolean in a variable is a copy. Read `app.count` where you need it, inside `render()` or `computed()`. [More, also about objects](./fine-grained-reactivity)

### My component does not follow the store. Why? {#component-does-not-follow}

A component follows what `render()` reads from a store. It does not follow a value read outside `render()`, or `json(store)` inside it. Read the store directly: `${app.items.length}`. [More](./guides/performance-best-practices)

### My effect or render runs forever. What did I do wrong? {#runs-forever}

It writes something that it also reads, after an `await`. That write starts it again:

```js
onUpdate(page, async () => {
  const id = page.userId; // the only thing it reads
  page.user = await loadUser(id); // fine: it does not read page.user
});
```

Do not load data in `render()`: each answer renders again, which loads again. Load in `onconnect()`, in an event handler, or in `onUpdate()` as above. A value that follows from others belongs in `computed()`.

### Does it run on a server (SSR)? I get "HTMLElement is not defined". {#not-defined-on-server}

Stores do, components need a browser. Stores, `jods/html` and `jods/persist/local` can be imported on a server, but `jods/element` cannot. Load the file with your components only in the browser, for example in an effect: `useEffect(() => { import("./user-card.js"); }, [])`. `window` and `localStorage` do not exist there either: `jods/persist/local` checks for you, and the full `jods/persist` does not. [More](./state-persistence#server-side-rendering-ssr)

### React warns about hydration: server and browser do not match. Why? {#hydration-warning}

The first render in the browser must show the same as the server. Saved data, a date or a random number makes it different. For saved data in React, load it after the first render with `usePersist`, without an `if (isLoading)` line. In React Router and Remix, fill the stores with `rehydrateClient()` before `hydrateRoot()`. [Saved data](./state-persistence#server-side-rendering-ssr), [React Router](./react-router/index.md#hydration)

### My HTML shows up as plain text with the tags visible. How do I show it as HTML? {#html-as-text}

A template always shows text as text. For HTML that you trust, set the property: `.innerHTML=${article.html}`. Clean text from other people first. [Example](./guides/web-components)

### The page shows "[object Object]" or the code of a function. Why? {#object-object}

- `render()` returned a list. Put it into a template: `` return html`${rows}` ``.
- You wrote `${user}` instead of `${user.name}`.
- For `const total = computed(...)`, write `${total()}`. On a store, `${cart.total}` is right.

In development, the console [names the first and the last mistake](./api-reference#development-hints).

### `aria-expanded=${false}` is not on the page. Why? {#aria-false}

`false` removes an attribute, and `true` sets it to an empty text. An `aria-` attribute needs the word, so write `` aria-expanded=${String(menu.open)} ``. [All kinds of values](./guides/web-components-reference#html)

### What I typed disappears, or a select jumps back. Why? {#typed-text-gone}

`.value=${...}` sets the field again at each render. Either write each letter to the store, with `` @input=${e => form.name = e.target.value} ``, or set only the start value and read the field on submit. For that, use `value=` on an input, `.defaultValue=` on a textarea and `?selected=` on the options of a select. [More](./guides/web-components#form-fields)

### My edit box shows the text of the previous item, or saves it into the wrong one. Why? {#wrong-item}

The same field now shows another item, and it kept what was typed. Give the element a `key`, in a list and also when one place shows first one item, then another:

```js
html`<main>${html`<todo-edit key=${todo.id} .todo=${todo}></todo-edit>`}</main>`;
```

Here the `key` only works in its own `` html`…` `` inside `${…}`, as above. [More](./guides/web-components#props-or-state)

### My input loses focus, or my rows get mixed up. Why? {#focus-lost}

Give each row a key: `` html`<li key=${item.id}>...</li>` ``. Use an id, not the position. Keep a template in one place too: two templates that look the same are different ones, and changing between them makes new elements. With `jods/h`, make inputs in `build()`. [More](./guides/web-components#lists-and-inputs)

### A button in my form, such as Delete, sends the form or reloads the page. Why? {#page-reloads}

Every button in a form sends it. One that should not, such as Delete, needs `type="button"`. For the others, put `@submit=${save}` on the form: then jods stops the reload, unless the form has `action` or `method`.

### Undo brings back the empty start values. Why? {#undo-empty}

Loading saved data counted as a change. Call `persist(todos, "todos")` first and `history(todos)` after it.

## Start {#start}

### How do I install it and write a first component? {#first-component}

`npm install jods`, then follow the [quickstart](./tutorials/quickstart). It takes 5 to 10 minutes.

### Does it work without a bundler, from a CDN or with an import map? {#no-bundler}

Yes. The published files are normal browser modules. Add an import map with `jods`, `jods/element` and each other part you use, and write your code in a `<script type="module">`. Copy the [HTML page that works](./tutorials/quickstart#no-build-html-note).

### Which browsers and which Node version does it need? {#browsers}

Chrome and Edge 93, Firefox 92, Safari 15.4, or later, and Node 18 or later. Import maps and `static styles` need newer browsers: Safari 16.4, and Firefox 108 or 101. [More](./intro)

### Which parts are there, and which one do I need? {#which-part}

Start with `store`, and add `jods/element` with `jods/html` for components. `jods/persist/local` saves, `jods/history` undoes. You download only what you import. [One default for each job](./guides/performance-best-practices)

### Can I use it with React, Preact, Vue or Svelte? {#frameworks}

Yes. React and Preact have a hook, `useJods(store)`. In Vue, Svelte and others, use a component made with jods as a normal HTML tag, or `onUpdate()`. [More](./guides/framework-integrations)

### When should I not use jods? {#when-not}

When many people edit the same text or list, use Yjs or Automerge. For one small widget, the browser alone is smaller and faster. jods is also young. [More](./about)

### How does it compare with Lit? {#lit}

The templates look alike. Lit is smaller, and you bring your own store for shared state. In jods, components follow each store they read, and undo, saving and sync come with it. You can also [use both together](./guides/web-components-reference#lit). [More](./comparison#closest)

### How does it compare with Redux, Zustand, MobX, Valtio or signals? {#other-stores}

In jods, you change a plain object, as in Valtio and MobX, without actions or copies. Zustand and Preact Signals are smaller and faster at plain changes. [Side by side](./comparison)

### How big and how fast is it? {#size-and-speed}

See [what each part adds to your app](./bundle-size#adds) and the [benchmarks](./benchmarks), also where jods loses.

### How do I update from an older version? {#upgrade}

Follow [Upgrading](./upgrading). It lists what to change for each version.

### How do I help my coding agent write jods? {#agents}

Connect the [MCP server](./tutorials/llm-portal#jods-mcp), or let it read `node_modules/jods/USAGE.md`, one short page. All docs are in [llms.txt](https://jods.run/llms.txt).

## Data in a store {#state}

### How do I change nested objects and lists? Do I need copies? {#nested}

No copies. Change them directly: `cart.items.push(item)`, `cart.items[0].quantity++`, `delete cart.coupon`. In TypeScript, give an empty list its type, or `push()` is an error: `store({ items: [] as Item[] })`. [More](./guides/state-update-flow)

### How do I get a total, a count or a filtered list? {#derived}

Use `computed()`. It is always up to date, and is worked out again only when something it reads has changed:

```js
cart.total = computed(() =>
  cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
);
```

In TypeScript, put it into the object you give to `store()`, with the type it returns: `total: computed((): number => ...)`.

### Right after a change, my code or test still sees the old page. When does it update? {#when-does-it-render}

The store changes at once, `computed()` values too. The page follows right after the current code has finished, with one render for all changes. To look at the page in your code, first `await Promise.resolve()`. If a component gets new props from another one, wait a little longer: `await new Promise(done => setTimeout(done))`. `onUpdate()` is different: it runs at once, for each write. [More](./guides/state-update-flow)

### How do I run code when something changes, and stop it again? {#on-change}

`const stop = onUpdate(app, () => document.title = app.title)`. It runs once now, and again when something it read in `app` has changed. It does not follow other stores that it reads. Call `stop()` to end it. To send changes to a server, skip the first run, or each page load sends a request: `app.subscribe(send, { skipInitialCall: true })`. [More](./api-reference#onupdate)

### How do I make several changes count as one? {#batch}

A component renders once anyway. For `onUpdate()` and undo, use `batch(board, () => { ... })` from `jods/batch`. The first argument is the store. [More](./batch)

### How do I set everything back to the start values with one button? {#reset}

Make the start values in a function, so each reset gets new ones:

```js
const start = () => ({ theme: "light", tags: [] });
const options = store(start());

const reset = () => Object.assign(options, start());
```

The same lists and objects would otherwise be shared, and the changes in them would stay. A key that is not among the start values stays as it is. For one undo step, put it into `batch()`.

### After a reload, my date is text and my Map is empty. What can a store hold? {#dates-and-maps}

Best are text, numbers, lists and plain objects. After saving, syncing or an undo, a date is a text, and a `Map` or `Set` is an empty object. So store a date as text or a number. A change inside a date, a `Map`, a `Set` or a class instance also does not update the page, unless you [put in a new one](./api-reference#store). [More](./state-persistence#what-is-saved)

### How do I get a plain copy, to log or send? {#plain-copy}

`json(cart)` returns a normal object, with the `computed()` values in it. To see what changed between two copies, use [`diff(before, after)`](./api-reference#diff).

### One big store or several? {#how-many-stores}

One per subject, each in its own file. Keep apart what lives differently: what people can undo, what is saved, and what belongs only to this tab. [More](./guides/complex-state-patterns)

### How do I load data with a spinner, and ignore an old answer when the id changes? {#load-data}

Call the load function in `onUpdate()`, and stop the old request with an `AbortController` before you start a new one. Copy the [example](./guides/complex-state-patterns#load-data), with loading and error states.

### How do I test my state and my components? {#testing}

State needs nothing special: make a new store in each test. Components run in Node with `linkedom` or `jsdom`, or in a real browser. After a click, wait before you look at the page, or you see [the old one](#when-does-it-render). [More](./guides/web-components#testing)

## Components {#components}

### How do I pass data into a component? {#props}

List the inputs with their defaults: `static props = { user: null, size: 40 }`. Pass objects, lists and functions with a dot, `.user=${user}`, and take them in `render({ user, size })`. Text and numbers can also be attributes: `size="64"`. A boolean attribute counts as true when it is there, so `disabled="false"` is true. [More](./guides/web-components#props)

### What are the right TypeScript types for `static props` and `render({ card })`? {#props-types}

Give the type in the defaults, and use it in `render()`. Event handlers need no types:

```ts
class CardView extends JodsElement {
  static props = { card: null as Card | null, onPick: (_id: number): void => {} };
  render({ card, onPick }: typeof CardView.props) {
    return html`<button @click=${() => card && onPick(card.id)}>${card?.title}</button>`;
  }
}
```

If other code sets the props, such as `view.card = card`, write `extends JodsElement<typeof CardView.props>`. [More](./guides/web-components-reference#static-props)

### How does a component tell its parent that something happened? {#events}

If both use the same store, change the store. Otherwise send an event with `dispatchEvent()` and listen with `@pick=${...}`. [Example](./guides/web-components#events)

### May a child change the data of its parent? {#child-changes-data}

Yes. Pass the object from the store, `.todo=${todo}`, and change it in the child: `todo.done = !todo.done`. Everyone who shows it follows. [More](./guides/web-components#props-or-state)

### How do I give each element its own state? {#own-state}

Make the store a field of the class: `state = store({ open: false })`, and read it with `render({ state })`. A store outside the class is shared by all elements.

### My CSS or Tailwind does nothing in a component. Is there a shadow root? {#shadow-root}

Only if you wrote `static shadow = true`. Then the page's CSS stays out, and `static styles` is for your own: good for widgets on other people's pages. Without that line, the component is part of the page: your CSS and Tailwind work in it, and `document.querySelector()` finds what is in it. Tailwind also has to scan the files with your templates. [More](./guides/web-components#styling)

### How do I show a list with add, remove and reorder? {#lists}

Use `.map()` with a key: `` ${todos.items.map(item => html`<li key=${item.id}>${item.text}</li>`)} ``. Then use `push()` and `splice()`, or assign a new list. [Full example](./guides/web-components#lists-and-inputs)

### How do I reorder rows with drag and drop? {#drag-and-drop}

Remember the id when the drag starts, and move the item when it is dropped. With `batch()`, it is one undo step:

```js
import { batch } from "jods/batch";

let dragged;
function drop(index) {
  batch(todos, () => {
    const [item] = todos.items.splice(todos.items.findIndex(i => i.id === dragged), 1);
    todos.items.splice(index, 0, item);
  });
}

html`${todos.items.map((item, index) => html`
  <li key=${item.id} draggable="true" @dragstart=${() => dragged = item.id}
    @dragover=${e => e.preventDefault()} @drop=${() => drop(index)}>${item.text}</li>
`)}`;
```

Dragging like this does not work with the keyboard, so add buttons for up and down too.

### How do I focus a field that has just appeared? {#focus-new-field}

Change the store, and focus when the render is done:

```js
class NameField extends JodsElement {
  edit() {
    form.editing = true;
    queueMicrotask(() => this.querySelector("input").focus());
  }
  render() {
    return form.editing
      ? html`<input value=${form.name} />`
      : html`<button @click=${() => this.edit()}>${form.name}</button>`;
  }
}
```

With `static shadow`, use `this.root.querySelector()`. For a field in a child component, use [`onrender()`](./guides/web-components#after-render) there, and only once: it runs after each render. The `autofocus` attribute is not enough: browsers ignore it when something on the page already has the focus.

### How do I open a dialog or a modal? {#dialog}

Use the `<dialog>` of the browser. It handles focus and Escape, and stays open when the component renders again:

```js
class HelpButton extends JodsElement {
  render() {
    return html`
      <button @click=${() => this.querySelector("dialog").showModal()}>Help</button>
      <dialog>
        <form method="dialog"><button>Close</button></form>
      </dialog>
    `;
  }
}
```

To open it from other code, through a store, use [`onrender()`](./guides/web-components#after-render).

### How do I switch between pages? Is there a router? {#pages}

jods has no router. For a few pages, keep the address in a store. Links and the Back button then work:

```js
const nav = store({ page: location.hash });
addEventListener("hashchange", () => nav.page = location.hash);

class MyApp extends JodsElement {
  render() {
    return html`
      <a href="#">Home</a> <a href="#cart">Cart</a>
      ${nav.page === "#cart" ? html`<cart-page></cart-page>` : html`<home-page></home-page>`}
    `;
  }
}
```

For addresses without `#`, or to load data for each page, use a router, such as [React Router](./react-router/index.md).

### Is it safe to show text that users typed? {#user-text}

Yes. Text in a template never becomes HTML. Two places are yours to check: `.innerHTML=`, and links, because `href=${url}` also takes `javascript:...`. Accept only addresses that start with `https://`.

### How do I start and stop timers, requests and page events? {#timers}

Start them in `onconnect()`, and pass `{ signal: this.signal }` to `fetch` and `addEventListener`. They stop when the element is removed. Clear a timer in `ondisconnect()`. [When each method runs](./guides/web-components-reference)

### `jods/html`, `jods/h` or plain elements: which one? {#html-or-h}

`jods/html`, unless the size matters more to you than the comfort. [Sizes and differences](./guides/web-components#when-to-use-which)

### How do I use HTML that the server already made? {#server-html}

If only parts of it change, find those elements in `render()` and change them. You need no template then. [Both ways](./guides/web-components-reference#static-hydrate)

### My list or page is slow. What do I check? {#slow}

Look for copied objects and lists first, because everything that reads them renders. Then make each row its own component. [More](./guides/performance-best-practices#rows)

## Forms {#forms}

### How do I build a form with a Save button? {#save-button}

Set the start values with `value=`, and read the fields on submit. What someone types stays, also when the form renders again:

```js
function save(event) {
  settings.name = event.target.elements.name.value;
  event.target.reset();
}

html`<form @submit=${save}>
  <input name="name" value=${settings.name} />
  <button>Save</button>
</form>`;
```

After `reset()`, the field shows later changes from the store again. It resets every field in the form, so save all of them first. On a `<textarea>`, use `.defaultValue=`, because it has no `value` attribute. [Also with a select](./guides/web-components#form-fields)

### How do I check a form and show errors? {#form-errors}

Put the errors into a `computed()`, so they follow each letter. [By hand](./guides/complex-state-patterns), or [with Zod](./zod-integration).

### How do I stop a form from being sent twice? {#sent-twice}

Set `form.busy = true` before the request and `false` in `finally`, and write `` <button ?disabled=${form.busy}>Send</button> ``. The button is off before the next click arrives, and Enter does not send either. Your server should still check for doubles.

## Undo {#undo}

### How do I add undo and redo? {#add-undo}

`const boardHistory = history(board)` from `jods/history`. Then call `boardHistory.undo()` and `boardHistory.redo()`. For the buttons, use `?disabled=${!boardHistory.canUndo}`. From 4.6 on, `const { undo, redo } = history(board)` works too. But read `canUndo` and `canRedo` from the history each time: a copy never changes. [Example](./time-travel-debugging#undo)

### How do I make fast typing one undo step? {#undo-typing}

`history(note, { throttleMs: 300 })`. Otherwise each letter is a step. The 300 ms count from the first letter, not from a pause, so longer typing makes a few steps. Call `noteHistory.flush()` when the field loses the focus. [More](./time-travel-debugging#steps)

### Is there a limit on undo steps, and do they survive a reload? {#undo-limit}

You can go back 49 steps: 50 states are kept, and one of them is the current one. For more, use `history(board, { maxEntries: 200 })`. After a reload the data is there if you save it, but the undo steps are gone.

### Is an undo saved too? Does a change from another tab become an undo step here? {#undo-and-tabs}

Yes to both. An undo is a change like any other, so `persist()` saves it and other tabs get it. A change from another tab or person becomes a step here. **So `undo()` takes back the last change to the store, also when someone else made it, and it is gone for everyone.** Keep apart what should not be undone together: put it into another store, with its own key.

### Do objects stay the same after an undo, or when another tab changes them? {#same-objects}

Not always, so **keep an id, not the object.** After an undo, lists and objects are new ones: a write to an object you took out before is lost. When another tab changes data, list items are matched by position. If it deletes the first item, the object you hold now shows the next one, and you would change the wrong item. Find it again each time: `todos.items.find(item => item.id === selectedId)`.

### How do I look at past states while debugging? {#debug-history}

Load `history(cart)` only in development, and use `cartHistory.entries` and `cartHistory.travelTo(0)` in the console. [More](./time-travel-debugging#only-in-development)

## Saving and tabs {#saving}

### How do I keep data after a reload? {#keep-data}

`persist(settings, "app-settings")` from `jods/persist/local`, once, next to the store. It loads now and saves after each change. [All ways to save](./state-persistence#which-one)

### `validate` says no to saved data. What happens to it, and to my start values? {#validate-says-no}

Your start values stay. The saved data stays too, until your app changes something. Then jods copies it to `<key>.backup`, and your values replace it. A backup that is already there is never overwritten. This is for `jods/persist/local`. [More](./state-persistence#validate-local)

### My data gets a new shape. What happens to data that is already saved? {#new-shape}

New top-level keys, and new keys in saved objects, get their start value. For other changes, raise `version` and turn the old data into the new shape in `migrate(old)`. With a new `version` and no `migrate`, saved data is dropped. [More](./state-persistence#lean-local-and-session-helpers)

### Storage is full or blocked: error or silence? {#storage-full}

Silence with `jods/persist/local`. The app keeps working, and the change stays on the page. jods tries again at the next change, but after a reload, what was not saved is gone. To tell people, use the full `jods/persist`: it calls `onError(error, "save")`. Without `onError`, it is silent too. [More](./state-persistence#error-handling)

### Two tabs write at the same time: who wins? {#two-tabs}

With `jods/persist/local`, both changes stay if they are in different top-level keys. In the same key, the last save wins for the whole key: if both add to `items` within about 100 ms, one of the two is lost. If one tab has saved before the other changes something, both stay. The full `jods/persist` does not merge: there the last save wins for everything. [More](./state-persistence#which-one)

### Another tab changes something while I type in a form: is my text lost? {#typing-and-tabs}

Not if you set the start value with `value=` and read the field on submit. Then your text stays, also when the other tab changes, moves or deletes other items, or the same one. Give each row a `key`. If the item itself is deleted, its row goes away with your text. With `.value=`, the text can be replaced at each render. [More](./guides/web-components#form-fields)

### How do I save only some fields, or keep secrets out? {#save-some}

`persist(settings, "app-settings", { exclude: ["token"] })`, or `include`. Do not save passwords or tokens at all: every script on the page can read them. [Nested keys](./state-persistence#selective-persistence)

### How do I save a lot of data, or on my server? {#save-elsewhere}

For a lot of data, `await persist(notes, "notes")` from [`jods/persist/indexeddb`](./state-persistence#lean-indexeddb-helper). For a server, the full `jods/persist` with a [storage adapter](./storage-adapters#web-api-storage-adapter).

### How do I delete saved data, for example at sign-out? {#delete-saved}

First call the function that `persist()` returned, and then `clearPersisted(localStorage, "app-settings")` from `jods/persist`. In the other order, a waiting change is saved again. [More](./state-persistence#helper-functions)

## Live data {#live}

### How do I share a store between people, devices or tabs? {#share}

`sync(socket, board)` from `jods/sync` sends changes and applies the ones that arrive. If only the tabs of one browser must follow each other, `jods/persist/local` alone is enough. **Do not use both on one store:** with two open tabs, the last change can be lost. Together with `jods/sync`, save with the full `jods/persist`. [More](./sync/framework-integration)

### What may others see and change, and what if two people change the same thing? {#sync-rules}

List what is shared: `allowKeys: ["tasks"]`. Check what arrives with `validateSchema`, and check it on your server too. If two people change the same value or list at the same moment, **they can end up with different data.** Give each person their own key, or keep items by id in an object. [More](./sync/api-reference#guarantees)

### What happens when the connection drops? {#connection-drops}

Changes wait, and are sent when the socket opens again. A browser `WebSocket` does not reopen by itself, so use one that does. What others sent in the meantime does not come again, so load the current state after a break. [More](./sync/api-reference#guarantees)

### How do I use something other than WebSockets? {#other-transports}

Server-Sent Events with `fetch`, Socket.io, workers and iframes all work. [Examples](./sync/api-reference#transports)

### How do I show an AI answer while it is still coming in, and let people stop it? {#streaming}

`stream()` from `jods/stream` puts each part into the store. A Stop button must call the function it returned and also abort the `fetch`. [Example](./streaming)

### Live data comes too fast. What now? {#too-fast}

`throttleMs: 200` in `stream()` collects what arrives and applies it together. Nothing is dropped. [More](./streaming)

## Languages, Remix and React Router {#more}

### How do I translate my app? {#translate}

`jods/i18n`: keep the language and the texts in a store, and call `t("hello")` while rendering. It also formats dates, money and plurals. A missing text comes from the `fallback` language, or shows its key. [More](./i18n)

### How do I use jods with loaders and actions? {#loaders}

`defineStore()` from `jods/react-router` or `jods/remix` holds the start values, the loader and the form handlers. [React Router](./react-router/index.md), [Remix](./remix/index.md). Without loaders, `jods/react` is enough.

### How do I keep the data of different users apart on the server? {#users-apart}

A store in a module on a server is shared by all visitors. Use `defineStore()`, which makes a new one for each request, and save in a database. Everything in such a store goes to the browser, so leave secrets out. [More](./guides/framework-integrations#on-a-server)

### Why is the store empty in the browser after server rendering? {#empty-after-ssr}

The browser has its own copy. Fill it with `rehydrateClient()`, once before the page starts and again after each form. [React Router](./react-router/index.md#hydration), [Remix](./remix/index.md#hydration)

### How do I handle form errors and pending states with Remix? {#remix-forms}

Return the errors from the handler, and read them on the page. [Errors](./remix/common-patterns#-form-validation), [pending](./remix/common-patterns#-tracking-loadingsubmission-state), [show the result early](./remix/common-patterns#-optimistic-ui-updates)
