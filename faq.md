# Questions and Answers

> Short answers to the questions people and coding agents ask when they build with jods

# ❓ Questions and Answers

Each answer stands alone, so you can read only the one you need. Something missing? [Ask here](https://github.com/clamstew/jods/issues/426).

In the examples, `form`, `todos` and so on are stores made with `store({ ... })`. `html` comes from `jods/html`.

## Why does it not work? {#why}

### Why does my element show nothing at all? {#nothing-shows}

- The file is not imported, `define()` is missing, or the name has no hyphen.
- `render()` returns nothing: `return` with a line break after it does that.
- It fails on data that is not there yet, as in "Cannot read properties of null". Show [something else until then](#load-data).

Look in the console: in development, jods [names some mistakes](https://jods.run/api-reference.md#development-hints) there. [More](https://jods.run/guides/web-components.md#nothing-shows)

### I pushed an item or changed a value, and the page still shows the old one. Why? {#no-update}

Either you changed something that is not the store, or `render()` does not read the store:

- **A value in a variable outside `render()`** never changes. Read `app.count` inside `render()` or `computed()`.
- **A copy:** `json(store)`, `[...store.items]` and `store.items.filter(...)` return new lists. Change `store.items` itself.
- **The object you put in:** after `store.items.push(item)`, change `store.items.at(-1).done`, not `item.done`.
- **A list in `static props`:** if it is from a store, change it, `card.items.push(x)`. With `card.items = next`, only the child shows the new list, and the parent keeps the old one. To replace it for both, pass its owner, `.cart=${cart}`, and write `cart.items = next`. If the list is not from a store, assign a new one.
- **One object in two places,** as after `list.selected = list.rows[0]`: after a reload or an undo they are two objects, and a change to one does not show in the other. [Keep the id](#selected-item).
- **A `Date`, `Map`, `Set` or class instance:** put in a new one.
- **In React:** write to the store, not to what `useJods()` returned. [More](https://jods.run/guides/framework-integrations.md#troubleshooting)

### Right after a change, my code or test still sees the old page. When does it update? {#when-does-it-render}

The store changes at once, `computed()` values too. The page follows right after the current code has finished, with one render for all changes. To look at the page in your code, first `await Promise.resolve()`. If a component gets new props from another one, wait a little longer: `await new Promise(done => setTimeout(done))`. `onUpdate()` is different: it runs at once, for each write. [More](https://jods.run/guides/state-update-flow.md)

### My effect or render runs forever. What did I do wrong? {#runs-forever}

It writes something that it also reads, after an `await`. That write starts it again:

```js
onUpdate(page, async () => {
  const id = page.userId; // the only thing it reads
  page.user = await loadUser(id); // fine: it does not read page.user
});
```

Do not load data in `render()`: each answer renders again, which loads again. Load in `onconnect()`, in an event handler, or in `onUpdate()` as above. A value that follows from others belongs in `computed()`.

### The page shows "[object Object]", or my component gets text instead of my object. Why? {#object-object}

- You passed an object as an attribute, so it arrives as text or not at all. Put a dot in front: `` <user-card .user=${user}></user-card> ``, and list `user` in `static props`.
- `render()` returned a list. Put it into a template: `` return html`${rows}` ``.
- You wrote `${user}` instead of `${user.name}`.
- The page shows the code of a function: for `const total = computed(...)`, write `${total()}`. On a store, `${cart.total}` is right.

In development, the console [names some of these](https://jods.run/api-reference.md#development-hints).

### My HTML shows up as text with the tags visible. And is text from users safe? {#html-as-text}

Yes, it is safe: text in a template never becomes HTML. For HTML that you trust, set the property: `.innerHTML=${article.html}`. Clean HTML from other people first, for example with DOMPurify. Check links too, because `href=${url}` also takes `javascript:...`: accept only addresses that start with `https://`.

### Does `aria-expanded=${false}` write the word? {#aria-false}

Yes. An `aria-` attribute writes `true` and `false` as `"true"` and `"false"`. `null` and `undefined` still remove it. Other attributes keep the HTML rule: `false` removes them, and `true` sets an empty text. [All kinds of values](https://jods.run/guides/web-components-reference.md#html)

### My edit box shows the text of the previous item, or saves it into the wrong one. Why? {#wrong-item}

The same field now shows another item, and it kept what was typed. Give the element a `key`, in a list and also when one place shows first one item, then another:

```js
html`<main><todo-edit key=${todo.id} .todo=${todo}></todo-edit></main>`;
```

Before 5.0, this `key` only works in its own `` html`…` ``: `` <main>${html`<todo-edit key=…></todo-edit>`}</main> ``. [More](https://jods.run/guides/web-components.md#props-or-state)

### My input loses focus, or my rows get mixed up. Why? {#focus-lost}

Give each row a key: `` html`<li key=${item.id}>...</li>` ``. Use an id, not the position or the text. Keep a template in one place too: two templates that look the same are different ones, and changing between them makes new elements. With `jods/h`, make inputs in `build()`. [More](https://jods.run/guides/web-components.md#lists-and-inputs)

### A button in my form, such as Delete, sends the form or reloads the page. Why? {#page-reloads}

Every button in a form sends it. One that should not, such as Delete, needs `type="button"`. For the others, put `@submit=${save}` on the form: then jods stops the reload, unless the form has `action` or `method`.

### After an undo or a change in another tab, my code changes the wrong item, or none. Why? {#same-objects}

**Keep an id, not the object.** After an undo, lists and objects are new ones: a write to an object you took out before is lost. When another tab changes data, list items are matched by position. If it deletes the first item, the object you hold now shows the next one, and you would change the wrong item. Find it again each time: `todos.items.find(item => item.id === selectedId)`.

### Does it run on a server, or in tests? I get "HTMLElement is not defined". {#not-defined-on-server}

Stores do, components need a browser. **In tests,** set the globals of `linkedom` or `jsdom` before you import the component, with `await import()`: [example](https://jods.run/guides/web-components.md#testing). With Vitest, `environment: "jsdom"` is enough. **On a server,** stores, `jods/html` and `jods/persist/local` can be imported, but `jods/element` cannot. Load the file with your components only in the browser, for example in an effect: `useEffect(() => { import("./user-card.js"); }, [])`. `window` and `localStorage` do not exist there either: `jods/persist/local` checks for you, and the full `jods/persist` does not. [More](https://jods.run/state-persistence.md#server-side-rendering-ssr)

### After server rendering, the store is empty in the browser, or React warns about hydration. Why? {#hydration-warning}

The browser has its own copy of the store, and its first render must show the same as the server. For data from the server, use what your framework brings into the browser, such as `useLoaderData()`. For data saved in the browser, call `persist()` in an effect, or use `usePersist`, without an `if (isLoading)` line. A date or a random number in the first render also gives the warning. [React Router and Remix](https://jods.run/guides/remix-react-router.md), [saved data](https://jods.run/state-persistence.md#server-side-rendering-ssr)

## Start {#start}

### How do I install it, with a bundler, from a CDN or with an import map? {#install}

With a bundler: `npm install jods`, then follow the [quickstart](https://jods.run/tutorials/quickstart.md). It takes 5 to 10 minutes.

Without one: the published files are normal browser modules. Add an import map with `jods`, `jods/element` and each other part you use, and write your code in a `<script type="module">`. Copy the [HTML page that works](https://jods.run/tutorials/quickstart.md#no-build-html-note).

### Which browsers and which Node version does it need? {#browsers}

Chrome and Edge 93, Firefox 92, Safari 15.4, or later, and Node 18 or later. Import maps and `static styles` need newer browsers: Safari 16.4, and Firefox 108 or 101. [More](https://jods.run/intro.md)

### Which parts are there, and which one do I need, `jods/html` or `jods/h`? {#which-part}

Start with `store`, and add `jods/element` with `jods/html` for components. `jods/persist/local` saves, `jods/history` undoes. `jods/h` is only for when size matters more than comfort: [differences](https://jods.run/guides/web-components.md#when-to-use-which). You download only what you import. [One default for each job](https://jods.run/guides/performance-best-practices.md)

### Can I use it with React, Preact, Vue or Svelte? {#frameworks}

Yes. React and Preact have a hook, `useJods(store)`. In Vue, Svelte and others, use a component made with jods as a normal HTML tag, or `onUpdate()`. [More](https://jods.run/guides/framework-integrations.md)

### How does it compare with Lit, Redux, Zustand, MobX or signals, and when should I not use it? {#compare}

You change a plain object, as in Valtio and MobX, without actions or copies. Components follow each store they read, and undo, saving and sync come with it. Lit, Zustand and Preact Signals are smaller. You can [use Lit and jods together](https://jods.run/guides/web-components-reference.md#lit). [Side by side](https://jods.run/comparison.md)

**Not for:** many people who edit the same text or list (use Yjs or Automerge), or one small widget, where the browser alone is smaller and faster. jods is also young. [More](https://jods.run/about.md)

### How big and how fast is it? {#size-and-speed}

See [what each part adds to your app](https://jods.run/bundle-size.md#adds) and the [benchmarks](https://jods.run/benchmarks.md), also where jods loses.

### How do I update from an older version? {#upgrade}

Follow [Upgrading](https://jods.run/upgrading.md). It lists what to change for each version.

### How do I help my coding agent write jods? {#agents}

Connect the [MCP server](https://jods.run/tutorials/llm-portal.md#jods-mcp), or let it read `node_modules/jods/USAGE.md`, one short page. All docs are in [llms.txt](https://jods.run/llms.txt).

## Data in a store {#state}

### How do I change nested objects and lists? Do I need copies? {#nested}

No copies. Change them directly: `cart.items.push(item)`, `cart.items[0].quantity++`, `delete cart.coupon`. In TypeScript, give an empty list its type, or `push()` is an error: `store({ items: [] as Item[] })`. [More](https://jods.run/guides/state-update-flow.md)

### How do I get a total, a count, or a filtered or sorted list? {#derived}

Use `computed()`. It is always up to date, and is worked out again only when something it reads has changed:

```js
cart.total = computed(() =>
  cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
);
```

To sort, sort a copy: `[...cart.items].sort(...)`. `sort()` alone changes the store.

In TypeScript, put it into the object you give to `store()`, with the type it returns: `total: computed((): number => ...)`.

### How do I remember which item is selected or open? {#selected-item}

Keep its id, not the object:

```js
const list = store({
  rows: [{ id: 1, title: "Milk" }, { id: 2, title: "Bread" }],
  selectedId: 1,
});
const selected = computed(() => list.rows.find(row => row.id === list.selectedId));
```

Select with `list.selectedId = row.id`. Read and change it with `selected()`, as in `selected().title = "Oat milk"`. It is `undefined` when the item is gone.

After `list.selected = list.rows[0]`, one object is in two places. A change to one shows in the other, but only until a reload or an undo: then they are two objects. When another tab or another person selects another row, `jods/persist/local` and `jods/sync` select that row here too. Up to 6.2.0 they wrote it into the first row, so that row was lost. `jods/persist/session` and `jods/persist/indexeddb` still do that when the page loads. Before 5.0, `subscribe()`, `json()` and `jods/sync` can miss a change even earlier.

### How do I run code when something changes, and stop it again? {#on-change}

`const stop = onUpdate(app, () => document.title = app.title)`. It runs once now, and again when something it read in `app` has changed. Taking a list or an object without reading the values inside it does not hear of those nested writes. It also follows single values that it reads from other stores, but not `json(other)`. Call `stop()` to end it. To send changes to a server, skip the first run, or each page load sends a request: `app.subscribe(send, { skipInitialCall: true })`. [More](https://jods.run/api-reference.md#onupdate)

### How do I make several changes count as one? {#batch}

A component renders once anyway. For `onUpdate()`, use `batch(board, () => { ... })` from `jods/batch`. The first argument is the store. One turn is already one undo step. Across turns, use `history(board, { throttleMs })`. [More](https://jods.run/batch.md)

### How do I set everything back to the start values with one button? {#reset}

Make the start values in a function, so each reset gets new ones:

```js
const start = () => ({ theme: "light", tags: [] });
const options = store(start());

const reset = () => Object.assign(options, start());
```

The same lists and objects would otherwise be shared, and the changes in them would stay. A key that is not among the start values stays as it is. One turn is already one undo step. Use `batch()` so `onUpdate` runs once.

### After a reload, my date is text and my Map is empty. What can a store hold? {#dates-and-maps}

Best are text, numbers, lists and plain objects. After saving or syncing, a date is a text, and a `Map` or `Set` is an empty object. Undo keeps them (from version 4.8 on). So store a date as text or a number. A change inside a date, a `Map`, a `Set` or a class instance also does not update the page, unless you [put in a new one](https://jods.run/api-reference.md#store). [More](https://jods.run/state-persistence.md#what-is-saved)

### How do I get a plain copy, to log or send? {#plain-copy}

`json(cart)` returns a normal object, with the `computed()` values in it. To see what changed between two copies, use [`diff(before, after)`](https://jods.run/api-reference.md#diff).

### One big store or several? {#how-many-stores}

One per subject, each in its own file. Keep apart what lives differently: what people can undo, what is saved, and what belongs only to this tab. [More](https://jods.run/guides/complex-state-patterns.md)

### How do I load data, show a spinner, and cancel when the user leaves or the id changes? {#load-data}

Start in `onconnect()`, and show something else until the data is there:

```js
class UserPage extends JodsElement {
  async onconnect() {
    const { signal } = this;
    try {
      const response = await fetch("/api/user", { signal });
      if (!response.ok) throw new Error("Could not load the user");
      page.user = await response.json();
    } catch (error) {
      if (!signal.aborted) page.error = error.message;
    }
  }
  render() {
    return page.user ? html`<b>${page.user.name}</b>` : html`<p>${page.error || "Loading…"}</p>`;
  }
}
```

`this.signal` stops the request when the element is removed. If an id can change, load in `onUpdate()` and stop the old request yourself, so an old answer cannot win: [example](https://jods.run/guides/complex-state-patterns.md#load-data).

### How do I test my state and my components? {#testing}

State needs nothing special: make a new store in each test, and call `localStorage.clear()` if you save it. Components run in Node with `linkedom` or `jsdom`, whose globals must be there before the import, or in a real browser. After a click, wait before you look at the page, or you see [the old one](#when-does-it-render). [More](https://jods.run/guides/web-components.md#testing)

## Components {#components}

### How do I pass data into a component? {#props}

List the inputs with their defaults: `static props = { user: null, size: 40 }`. Pass objects, lists and functions with a dot, `.user=${user}`, and take them in `render({ user, size })`. Text and numbers can also be attributes: `size="64"`. A boolean attribute counts as true when it is there, so `disabled="false"` is true. [More](https://jods.run/guides/web-components.md#props)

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

If other code sets the props, such as `view.card = card`, write `extends JodsElement<typeof CardView.props>`. [More](https://jods.run/guides/web-components-reference.md#static-props)

### How does a child tell its parent something, or change its data? My event never arrives. {#events}

With data from a store, change it in the child. Pass the object, `.todo=${todo}`, and write `todo.done = true`: [everyone who shows it follows](https://jods.run/guides/web-components.md#props-or-state). Otherwise send an event:

```js
class ColorPick extends JodsElement {
  pick(color) {
    this.dispatchEvent(new CustomEvent("pick", { detail: color, bubbles: true, composed: true }));
  }
  render() {
    return html`<button @click=${() => this.pick("red")}>Red</button>`;
  }
}
```

The parent listens with `@pick=${e => theme.color = e.detail}`. Without `bubbles`, only a listener on the child itself hears it. Without `composed`, it does not leave a shadow root. [More](https://jods.run/guides/web-components.md#events)

### How do I give each element its own state? {#own-state}

Make the store a field of the class: `state = store({ open: false })`, and read it with `render({ state })`. A store outside the class is shared by all elements.

Plain class fields such as `open = false` are not reactive. Put the value in a store. Or call `this.update()` after each change to a plain field. For bookkeeping that should not re-render, use `_field` or `#field`.

In development builds only, if `render()` read the field, you later assigned a value to it, and nothing re-rendered, `jods/element` warns once per class and field. In-place changes such as `this.items.push(x)` or `this.draft.text = "hi"` do not warn. The warning adds 0 B in production. [More](https://jods.run/guides/web-components.md#own-fields-not-reactive)

### My CSS or Tailwind does nothing in a component. Is there a shadow root? {#shadow-root}

Only if you wrote `static shadow = true`. Then the page's CSS stays out, and `static styles` is for your own: good for widgets on other people's pages. Without that line, the component is part of the page: your CSS and Tailwind work in it, and `document.querySelector()` finds what is in it. Tailwind also has to scan the files with your templates. [More](https://jods.run/guides/web-components.md#styling)

### How do I show a list with add, remove and reorder, or a text when it is empty? {#lists}

Use `.map()` with a key: `` ${todos.items.map(item => html`<li key=${item.id}>${item.text}</li>`)} ``. For an empty list, write `` ${todos.items.length ? rows : "Nothing yet"} ``. To change it, use `push()` and `splice()`, or assign a new list. [Full example](https://jods.run/guides/web-components.md#lists-and-inputs)

### How do I reorder rows with drag and drop? {#drag-and-drop}

Remember the id when the drag starts, and move the item when it is dropped. One turn is already one undo step. Use `batch()` so `onUpdate` does not see a half move:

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

With `static shadow`, use `this.root.querySelector()`. For a field in a child component, use [`onrender()`](https://jods.run/guides/web-components.md#after-render) there, and only once: it runs after each render. The `autofocus` attribute is not enough: browsers ignore it when something on the page already has the focus.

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

To open it from other code, through a store, use [`onrender()`](https://jods.run/guides/web-components.md#after-render).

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

With more pages, [put the views in an object](https://jods.run/guides/complex-state-patterns.md#pages). For addresses without `#`, or to load data for each page, use a router, such as [React Router](https://jods.run/guides/remix-react-router.md).

### How do I start and stop timers, requests and page events? {#timers}

Start them in `onconnect()`, and pass `{ signal: this.signal }` to `fetch` and `addEventListener`. They stop when the element is removed. For a timer, keep its number, `this.timer = setInterval(...)`, and call `clearInterval(this.timer)` in `ondisconnect()`. [When each method runs](https://jods.run/guides/web-components-reference.md)

### How do I use HTML that the server already made? {#server-html}

If only parts of it change, find those elements in `render()` and change them. You need no template then. [Both ways](https://jods.run/guides/web-components-reference.md#static-hydrate)

### My list or page is slow. What do I check? {#slow}

Look for copied objects and lists first, because everything that reads them renders. Then make each row its own component. [More](https://jods.run/guides/performance-best-practices.md#rows)

## Forms {#forms}

### How do I build a form with a Save button? What I type disappears, or a select jumps back. {#forms}

`.value=${...}` sets the field on each render. While an input has focus and the bound value is a number, jods keeps the typed text when that text is still the same number. A value that is not a number still sets the field. A different store value usually replaces the field. For a form with a Save button, use `value=`, and read the fields on submit. Then typed text stays, also when another tab changes the item:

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

`reset()` lets the fields follow the store again, so save all of them first. A `<textarea>` takes `value=` too (before 5.0, use `.defaultValue=`), but `${…}` between its tags shows nothing. For a select, use `?selected=` on its options. In a list, give each row a `key`.

Without a Save button, write each letter to the store: `` .value=${form.name} @input=${e => form.name = e.target.value} ``. [More](https://jods.run/guides/web-components.md#form-fields)

### How do I check a form, show errors, and stop it from being sent twice? {#form-errors}

Put the errors into a `computed()`, so they follow each letter. [By hand](https://jods.run/guides/complex-state-patterns.md), or [with Zod](https://jods.run/zod-integration.md).

Against sending twice, set `form.busy = true` before the request and `false` in `finally`, and write `` <button ?disabled=${form.busy}>Send</button> ``. Enter does not send then either. Your server should still check for doubles.

## Undo {#undo}

### How do I add undo and redo? It takes back single letters, or empties my data. {#add-undo}

```js
import { history } from "jods/history";

const boardHistory = history(board);
```

Then call `boardHistory.undo()` and `boardHistory.redo()`. For the buttons, use `?disabled=${!boardHistory.canUndo}`, read from the history each time.

- **Single letters:** what someone types into a field is one step, until a pause of a second or another change. This needs jods 4.7 or newer.
- **Empty data:** loading saved data counted as a change. Call `persist()` first, and `history()` after it.
- **Several changes as one step:** one turn is already one step. Across turns, `history(store, { throttleMs })`.

[Example](https://jods.run/time-travel-debugging.md#undo)

### How far back does undo go, and does it also take back changes from other tabs or people? {#undo-limit}

50 steps: 50 undo steps are kept by default. For more, use `history(board, { maxEntries: 200 })`. After a reload the steps are gone.

An undo is saved and reaches other tabs like any change, and their changes are steps here. **So `undo()` takes back the last change to the store, also when someone else made it, and it is gone for everyone.** Put what should not be undone together into another store, with its own key.

### How do I look at past states, or see what changed, while debugging? {#debug-history}

To log each change, use `onUpdate(cart, () => console.log(json(cart)))`. For undo while debugging, load `history(cart)` only in development, and use `cartHistory.undo()`, `cartHistory.travelTo(0)`, or `${cartHistory.currentIndex} / ${cartHistory.length}` in the console. [More](https://jods.run/time-travel-debugging.md#only-in-development)

## Saving and tabs {#saving}

### How do I keep data after a reload, only until the tab is closed, or on my server? {#keep-data}

`persist(settings, "app-settings")`, once, next to the store. It loads now and saves after each change. The import says where:

- `jods/persist/local`: stays, and other open tabs follow
- `jods/persist/session`: only until the tab is closed
- `jods/persist/indexeddb`: for a lot of data. `await` it before you change the store
- the full `jods/persist`: for [your server](https://jods.run/storage-adapters.md#web-api-storage-adapter) or encrypted data. It is called differently

[Compare them](https://jods.run/state-persistence.md#which-one)

### My data gets a new shape, or the saved data is wrong. What happens to it? {#new-shape}

New keys get their start value. For other changes, raise `version` and turn the old data into the new shape in `migrate(old)`. With a new `version` and no `migrate`, saved data is dropped. [More](https://jods.run/state-persistence.md#lean-local-and-session-helpers)

If `validate` says no, your start values stay, and so does the saved data, until your app changes something. Then `jods/persist/local` copies it to `<key>.backup` first. The first backup is never overwritten: a later one goes to `<key>.backup2`, which holds the latest. [More](https://jods.run/state-persistence.md#validate-local)

### I deleted a setting, and after a reload it is back. Why? {#deleted-comes-back}

Your start value still has it. When jods loads, a key that is missing in the saved data gets its start value. Set it to `null` instead of deleting it, or start with an empty object, such as `colors: {}`. The full `jods/persist` replaces nested objects as a whole, so there a nested key stays deleted. Items removed from a list never come back. [More](https://jods.run/state-persistence.md#merge)

### Storage is full or blocked: error or silence? {#storage-full}

In the console, once. `jods/persist/local` and the full `jods/persist` do this from 4.8 on, `jods/persist/session` and `jods/persist/indexeddb` from 4.9 on. The app keeps working, and the change stays on the page. jods tries again at the next change, but after a reload, what was not saved is gone. To tell people, use `persist(todos, "todos", { onError: () => (page.warning = "Not saved"), onSave: () => (page.warning = "") })`. `onError` is called at each save that fails, and `onSave` after each save that worked. If the browser blocks the storage, the small versions do nothing and say nothing. [More](https://jods.run/state-persistence.md#error-handling)

### Two tabs write at the same time: who wins? {#two-tabs}

With `jods/persist/local`, both changes stay if they are in different places, also in one list (from 4.9 on): someone types in one item, and the other tab adds one. If both change the same item within about 100 ms, both add one, or one adds, removes or moves an item in front of the one that the other changes, the last save wins for the whole top-level key, and one of the two is lost. If one tab has saved before the other changes something, both stay. The full `jods/persist` does not merge: there the last save wins for everything. [More](https://jods.run/state-persistence.md#which-one)

### How do I save only some fields, or keep secrets out? {#save-some}

`persist(settings, "app-settings", { exclude: ["token"] })`, or `include`. Do not save passwords or tokens at all: every script on the page can read them. [Nested keys](https://jods.run/state-persistence.md#selective-persistence)

### How do I save two stores in one storage entry? {#stores-together}

With the full `jods/persist`: `persist(localStorage, [user, cart], { key: "my-app" })`. The stores must not have a top-level key in common. [More](https://jods.run/state-persistence.md#multiple-stores)

With the small versions, such as `jods/persist/local`, give each store its own name. Under one name, their data gets mixed up or lost.

### How do I save less often, for example while someone drags? {#save-less-often}

Often you need nothing: jods saves when nothing has changed for 100 ms, so a steady drag is saved once, at the end. `debounceMs: 3000` waits longer.

To save every three seconds while changes keep coming, use the full `jods/persist`: `persist(localStorage, board, { key: "board", throttleMs: 3000 })`. When the page is closed or hidden, a waiting change is saved at once. [More](https://jods.run/state-persistence.md#configuration-options)

### How do I delete saved data, for example at sign-out? {#delete-saved}

First call the function that `persist()` returned, and then `clearPersisted(localStorage, "app-settings")` from `jods/persist`. In the other order, a waiting change is saved again. The page still shows the data: set the store [back to its start values](#reset) between the two calls. [More](https://jods.run/state-persistence.md#helper-functions)

## Live data {#live}

### How do I share a store between people, devices or tabs, also without WebSockets? {#share}

`sync(socket, board)` from `jods/sync` sends changes and applies the ones that arrive. If only the tabs of one browser must follow each other, `jods/persist/local` alone is enough. You can use both on one store: while `sync()` is active, `persist/local` still saves to `localStorage` but does not take values from other tabs, either through storage events or when saving, so a change has one path. The full `jods/persist` also works with `jods/sync` and never takes from other tabs.

Server-Sent Events with `fetch`, Socket.io, workers and iframes work too: [examples](https://jods.run/sync/api-reference.md#transports). [More](https://jods.run/sync/framework-integration.md)

### With sync, what may others change, what if two people change the same thing, or the connection drops? {#sync-rules}

- **What others may change:** only `protect({ allowKeys: ["tasks"] })` from `jods/sync/protect`. Check what arrives with `validateSchema`, and on your server too.
- **Two people at once:** if they change the same value or list, **they can end up with different data.** Give each person their own key, or keep items by id in an object.
- **A break:** your changes wait until the socket opens again. A browser `WebSocket` does not reopen by itself, so use one that does. What others sent meanwhile does not come again, so load the current state.

[More](https://jods.run/sync/api-reference.md#guarantees)

### How do I show an AI answer or fast live data as it comes in, and let people stop it? {#streaming}

`stream()` from `jods/stream` puts each part into the store. A Stop button must call the function it returned and also abort the `fetch`. If data comes too fast, `throttleMs: 200` collects it and applies it together. Nothing is dropped. [Example](https://jods.run/streaming.md)

## Languages, Remix and React Router {#more}

### How do I translate my app? {#translate}

`jods/i18n`: keep the language and the texts in a store, and call `t("hello")` while rendering. It also formats dates, money and plurals. A missing text comes from the `fallback` language, or shows its key. [More](https://jods.run/i18n.md)

### How do I use jods with loaders, actions and forms in React Router or Remix? {#loaders}

What is on the server goes through the `loader` and the `action` of a route, without jods. A draft, or what is open on the page, goes into a `store()`, and `useJods()` from `jods/react` reads it. [A form with a draft, and one store for several pages](https://jods.run/guides/remix-react-router.md). From 5.0 on, `jods/react-router` and `jods/remix` are gone: [what to use now](https://jods.run/guides/remix-react-router.md#from-version-4)

### How do I keep the data of different users apart on the server? {#users-apart}

A store in a module on a server is shared by all visitors, so never write to it there. Keep the data in a database, and pass it to the page with your framework, for example with a `loader`. Everything a page gets can be read in the browser, so leave secrets out. [More](https://jods.run/guides/framework-integrations.md#on-a-server)
