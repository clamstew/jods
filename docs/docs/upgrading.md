---
title: Upgrading to version 7
description: What to change when you move an app to jods 7
---

# Upgrading to version 7 {#upgrading-to-version-7}

```bash
npm install jods@7
```

Most code for version 6 works as it is. Two things are different:

- **A store is only its data.** `todos.subscribe()` and `todos.getState()` are gone.
- **Who listens hears once, when your code is done.** In version 6, each assignment called the subscribers before the next line ran.

## From version 6 {#from-version-6}

These throw, and TypeScript shows them:

| You write | Write instead |
| --- | --- |
| `todos.subscribe(fn)` | `onUpdate(todos, fn)` |
| `todos.subscribe(fn, { skipInitialCall: true })` | `onUpdate(todos, fn)`, and [skip the first run](#skip-first) yourself |
| `todos.getState()` | `json(todos)`. It is plain data: a `Date` comes out as text, and functions are left out. Read those from the store, `todos.due` |

### These give no error {#no-error}

| You have | What changes in 7.0 |
| --- | --- |
| A line that needs what a subscriber did for the line before it | The subscriber has not run yet. Call `flush()` from `jods` in between. It runs all subscribers and draws all elements at once. Tests need this most |
| `todos.count = 1; stop();` | The subscriber does not hear of that change any more. If it should, call `flush()` before `stop()` |
| `try { todos.count = 1 } catch …`, for an error in a subscriber | The assignment no longer throws it. It is in the console, and the other subscribers run |
| `store = todos` or `stores = [todos]` in an element | Delete it. An element follows what its `render()` reads |
| A plain variable in `render()`, as in `if (!ready) return null` | If `render()` reads nothing from a store, nothing draws it again. Put `ready` into a store, or call `this.update()` |
| `store = other`, with a store from another library | It is not followed any more. [Listen to it yourself](#other-store) |
| `static hydrate = true` | Delete it. With `html` from `jods/html/hydrate`, each element takes over the HTML that is there |
| `batch()`, so that subscribers run once | Not needed for that any more. New: when it returns, the page is drawn too. So use it where the next line needs the new page, for example to focus a new field |
| `useJods()` or `onUpdate()` that reads one item of a list | It runs when any place of that list changes, so a little more often |

### Skip the first run {#skip-first}

`onUpdate()` always runs once at the start, because that run shows what it reads:

```js
import { json, onUpdate } from "jods";

let started = false;
onUpdate(form, () => {
  const data = json(form); // also in the first run, so that it is followed
  if (started) send(data);
});
started = true;
```

### A store from another library {#other-store}

```js
class CartCount extends JodsElement {
  onconnect() {
    this.stop = cart.subscribe(() => this.update());
  }

  ondisconnect() {
    this.stop();
  }

  render() {
    return html`${cart.getState().count}`;
  }
}
```

### Save and share {#save-and-share}

`jods/live` takes the place of `jods/persist` and `jods/sync`:

| In 6.x | In 7.0 |
| --- | --- |
| `persist(todos, "todos")` from `jods/persist/local` | `sync(saved("todos"), todos)` |
| `sync(socket, todos)` from `jods/sync`, and a server that passes messages on | `sync("/live", todos)` on the page, and `serve(socket, todos)` from `jods/live/server` on the server |

What version 6 has saved is not read by itself. This takes it over once:

```js
import { saved, sync } from "jods/live";

sync(saved("todos"), todos);

const old = localStorage.getItem("todos"); // the key you gave to persist()
if (old) {
  Object.assign(todos, JSON.parse(old));
  localStorage.removeItem("todos");
}
```

**Better in 7.0, with nothing to change:**

- `store` is a third smaller, and so is `jods/history`.
- An error in one subscriber no longer keeps the others from running.
- What one click changes is drawn once, without `batch()`.
- With `jods/live`, undo takes back only your own changes, not those of others.

## From version 5 {#from-version-5}

Most code for version 5 works as it is. `onUpdate()` and `subscribe()` now follow only what they read, the same rule as `computed()` and `JodsElement`. A callback that reads nothing still hears of every change. The change gives no error: some callbacks simply run less often.

These six changes are what 6.0 is when you come from 5.x (including 5.2.1):

| Change | What changed in 6.0 |
| --- | --- |
| 1. `onUpdate()` and `subscribe()` follow only what they read | In 5.x they heard every write below a root key they took. From 6.0 they hear only what they read. No error. Patterns below. |
| 2. A deleted item stays deleted in `jods/sync` | A change inside a missing item is dropped, so the delete wins. Seed an empty peer with the full state first. |
| 3. Filters for private data are an import | Old options throw. Import `filter` or `protect`. Table below. |
| 4. Change-based `History` | Full snapshots and `entries` are gone. Removed APIs, own methods, one turn per undo step, and in-place `Date` rules. See [Change 4](#change-based-history). |
| 5. `diff` comes from `jods/diff` | Import `diff` and `DiffResult` from `jods/diff`, not from `jods`. |
| 6. `jods/context` is removed | Share state with a prop, `ancestor()`, an imported module store, or `@lit/context`. See below. |

In 5.x, a subscriber that took a list or an object heard of every write below that root key. From 6.0 on, it hears only of the values it read while the callback ran.

Look for these patterns. The tracking ones give no error:

| You write | What changed in 6.0 |
| --- | --- |
| `onUpdate(s, () => scheduleRender(s.rows))`, or `const rows = s.rows; setTimeout(() => rows[0].n, 0)` | The callback took the list and read the row later. A write to `s.rows[0].n` no longer runs it. Read the values you need during the callback: `onUpdate(s, () => scheduleRender(s.rows[0].n))`. |
| `computed(() => s.items)` that returns the list without reading its items | `push()`, `sort()` and a write to a row no longer change that computed value. Read the items, or read `s.items.length` if that is what you need. |
| `{ ...s.obj }` | A write further inside, such as `s.obj.deep.x = 2`, no longer runs the callback. Read `s.obj.deep.x`, or use `json(s.obj)`. |
| `Object.keys(s.map)` | A new value of an existing key, such as `s.map.a = 2`, no longer runs it. Adding or removing a key still does. |
| `void outer.inner` | A write inside the nested store, such as `inner.v = 2`, no longer runs it. Read `outer.inner.v`, or read nothing if you want every change. |
| `entry.diff`, `history.entries`, `getEntries()`, or `getCurrentIndex()` | Gone. Use `h.currentIndex` and `h.length`. See [Change 4](#change-based-history). |

Importing `diff` or `DiffResult` from the main `jods` entry fails. Import them from `jods/diff`.

These still hear of every change in what they copy: a callback that reads nothing (`onUpdate(s, () => save())`), `json(s)`, `JSON.stringify(s.rows)`, and `s.getState()`.

In `jods/sync`, when one side deletes an object while another changes something in it, the delete wins (change 2). A change inside an object that is not there is skipped, so nobody gets half an item. A client that starts empty must get the full state first: send it as plain `changes`, or call `patch(store, state)` before `sync()`. See [What sync guarantees](./sync/api-reference#guarantees).

These calls throw. The error names the import:

| You write | What changed in 6.0 |
| --- | --- |
| `persist(storage, user, { denyList: ["password"] })`, or `allowList`, `sensitiveKeys`, `persistenceFilter` | Import `filter` from `jods/persist/filter`. Write `{ filter: filter({ denyList: ["password"] }) }`. The old option throws, and nothing is saved. |
| `user[NEVER_PERSIST] = ["password"]` | Pass `{ filter: filter() }` as well. Without it, `persist()` throws and saves nothing. |
| `sync(socket, user, { sensitiveKeys: ["token"] })`, or `allowKeys`, `allowPaths` | Import `protect` from `jods/sync/protect`. Write `{ protect: protect({ sensitiveKeys: ["token"] }) }`. The old option throws, and nothing is sent. |

The check for `__proto__`, `constructor` and `prototype` stays in `jods/persist` and `jods/sync`.

### `jods/context` is removed {#jods-context-removed}

`provide` and `consume` from `jods/context` are gone. Pick one of these:

- Parent renders children: pass the store as a property, `.tabs=${this.tabs}`.
- Markup in HTML (`<x-tabs><x-tab>`): `const host = ancestor(this, XTabs); if (!host) throw new Error("...");`. Prefer the parent class, not a string tag. In 6.0, `ancestor()` also walks assigned `<slot>` nodes (`n.assignedSlot || n.parentNode || n.host`).
- One copy per page: `import { cart } from "./stores"`.
- Lit `context-request` interop: use [`@lit/context`](https://lit.dev/docs/data/context/) ([#622](https://github.com/clamstew/jods/issues/622)).

Full decision table: [Where should state live?](./where-state-lives).

### Change-based `history()` {#change-based-history}

From 6.0, `history()` keeps only what each step changed, not a full copy of the store. Undo stays fast on large stores. See [Undo and time travel](./time-travel-debugging).

**Removed from `History`:** `entries`, `getEntries()`, and `getCurrentIndex()` are gone. Use the reactive properties `currentIndex` and `length` instead: `${h.currentIndex} / ${h.length}`, and `h.travelTo(h.length)` for the latest step. `debug` is removed from `HistoryOptions`. The exported types `HistoryEntry` and `IHistory` are gone.

**Own instance methods:** `undo`, `redo`, `travelTo`, `flush`, `clear`, and `destroy` are own properties of the instance. You cannot override `undo()` in a subclass. Assigning `h.undo = ...` on an instance still works. Compose or wrap a `History` instance when you need your own behavior.

**One turn = one undo step:** Writes in one synchronous JavaScript turn group into a single undo step, finalized in a microtask. `h.canUndo` reads `true` right after a write. Subscribers such as `onUpdate` or `render()` that track `h.canUndo` fire in that microtask. Call `h.flush()` when you need to seal a step immediately. Deleting or pasting begins a new step, so that undo can bring the text back.

**In-place `Date` mutations are not undone:** Mutating a `Date` in place (for example `task.due.setHours(9)`) is not seen by the store, so it is not a step. In return, `undo()` gives back the same `Date` object, as with a `Map`. Replace the `Date` to record a step.

```js
import { task } from "./stores";

// Before: the store does not see it, so it is not a step
task.due.setHours(9);

// After: replace the Date to record a step
const next = new Date(task.due);
next.setHours(9);
task.due = next;
```

**Still as in 5.x:** Added methods (`s.save = () => {}`) and computed values stay. They do not create phantom steps. A replaced computed value comes back on `undo()`. Saved text that becomes a `Date` on load or hydrate is no step.

## Within version 6 {#within-6}

These changes can matter if you come from 6.0:

| From | What changed |
| --- | --- |
| After 6.0 | `jods/react` needs React 18 or later. It uses `useSyncExternalStore` from `"react"`. React 16.8 and 17 are no longer supported. Optional `useJods(store, selector, isEqual)` skips re-renders when the selected value is unchanged. |
| After 6.0 | `subscribe()` and `onUpdate()` return a function with `Symbol.dispose`, so `using stop = store.subscribe(...)` unsubscribes at the end of the block. |
| After 6.0 | Without a selector, `useJods(store)` re-renders only when a value the component read has changed. |
| 6.1 | `ancestor()` throws when no parent matches. Pass `{ optional: true }` to get `null`. Prefer `const { tabs } = ancestor(this, XTabs);`. |
| After 6.1 | Nested reads in `useJods()` follow the same rule as `computed()` and `onUpdate()`. Reading `user.name` from the value it returns does not re-render when `user.age` changes. `useJods` from `jods/preact` follows the same rule, so it no longer re-renders after every store change. |
| 6.2 | Saved data that your app cannot use is kept every time, not only the first time. A later backup goes to `<key>.backup2`, and `clearPersisted()` removes both. If your app has a key of its own with that name, rename it. |

## From version 4 {#from-version-4}

Look for what you use:

| You use | What changed |
| --- | --- |
| `onUpdate(cart, (state, previous) => …)`, or the same with `cart.subscribe()` | The function gets no arguments. Read from the store: `onUpdate(cart, () => show(cart.total))`. To compare with the state before, see [below](#compare). |
| `cart.setState({ … })` | It is gone. Write the keys, `cart.note = "Gift"`, or several with `Object.assign(cart, { … })`. For one run of `onUpdate()`, put that into [`batch()`](./batch). One turn is already one undo step; across turns use `history(store, { throttleMs })`. Leave out `computed()` keys: writing one throws. |
| `jods/remix` or `jods/react-router` | Both are gone. Use the loaders and actions of your framework, and a plain `store()` with `jods/react`: [what to use now](./guides/remix-react-router#from-version-4). |
| `back()`, `forward()`, `canBack` or `canForward` of `history()` | They are gone. `undo()`, `redo()`, `canUndo` and `canRedo` do the same. |
| The same function given to `onUpdate()` or `subscribe()` twice | It now runs twice, and each call returns its own function to stop it. Before, the second call added nothing. |
| `key=${…}` on an element inside other markup | With a new key, jods now makes that element again, so typed text in it is gone. Before, it was only an attribute. If you need the attribute, call it `data-key`. |
| `json(store)` or `store.getState()` in `render()` | The element now follows the store, and renders after every change to it. [What to do instead](./guides/performance-best-practices) |
| A store inside another store | What listens to the outer store, such as `history` and `jods/persist/local`, now also notices changes that you make through the inner one. |

TypeScript shows the first four as errors, but not a function whose parameter is optional. In JavaScript, search for `jods/remix`, `jods/react-router`, `setState(`, `onUpdate(`, `subscribe(`, `.back(`, `.forward(`, `canBack` and `canForward`.

:::warning A function that only passes the state on does not throw

`cart.subscribe(state => localStorage.setItem("cart", JSON.stringify(state)))` now saves the word `undefined` in place of the data, without an error. Write `JSON.stringify(json(cart))`, or use [`persist`](./state-persistence). In development, the console names the mistake. A function that reads `state.count` throws when it runs.

:::

### Compare with the state before {#compare}

Keep the last `json()`:

```js
import { json, onUpdate } from "jods";
import { diff } from "jods/diff";

let before = json(cart);
onUpdate(cart, () => {
  const now = json(cart);
  console.log(diff(before, now));
  before = now;
});
```

**Better in 5.0, with nothing to change:**

- One object in two places, as after `list.selected = list.rows[0]`: a change to one shows in the other, also in `json()`, `persist` and `sync`. After a reload or an undo they are still two objects, so [keep the id](./faq#selected-item).
- `value=${…}` works on a `<textarea>` and a `<select>`. For a `<select>` in a form with `reset()`, use [`?selected=`](./faq#forms) on the options.
- An `onUpdate()` that reads only a `computed()` runs only when its value changes.
- A getter in a store, `get total() { … }`, stays up to date. Before, it kept its first value. `json(cart)` has its value, and `JSON.stringify(cart)` leaves it out, as with `computed()`. In an object further inside, such as a row, it becomes a plain value after a reload or an undo, so use a function there.

## Within version 4 {#within-4}

These small changes can matter if you come from an earlier 4.x:

| From | What changed |
| --- | --- |
| 4.1 | `render()` gets the element as its argument. If yours has an optional parameter of its own, such as `render(force = false)`, read that value from `this` instead. |
| 4.3 | `@submit` in `jods/html` no longer reloads the page, unless the form has an `action` or a `method`. To get the reload back, write `action=""`. |
| 4.4 | `static styles` is now the CSS of the shadow root. If yours means something else, rename it. |
| 4.6 | In `jods/history`, `undo()`, `redo()`, `canUndo` and `canRedo` replace `back()`, `forward()`, `canBack` and `canForward`. The old names worked until version 5. |
| 4.6 | `onrender()` runs after each render. If your component already has a method or a prop with that name, rename it. |
| 4.6 | In `jods/sync`, messages and `patch()` can no longer set the length of a list. To empty one, write `list: []`. |
| 4.7 | In `jods/history`, what someone types into a field is one step, not one per letter. `throttleMs` works as before. For one step per letter, call `flush()` after each write. |
| 4.8 | `diff()` gives `{ __old, __new }` when a list becomes an object, or an object a list. Before, it listed the keys of both. |
| 4.8 | In `jods/sync`, `sync(new BroadcastChannel("board"), board)` sends changes too. Before, it only received them. If that is what you want, set `receiveOnly: true`. |
| 4.9 | With `jods/persist/session` and `jods/persist/indexeddb`, the first save that fails goes to the console, and so does saved data that cannot be loaded. Before, they said nothing. To handle it yourself, use [`onError`](./state-persistence#error-handling). |
| 4.9 | With `jods/persist/local`, a save takes longer when another tab has just changed the same list. In one measurement: 11 ms instead of 1.3 with 1,000 items, and 150 ms instead of 13 with 10,000. |
| 4.9 | With `moduleResolution: node10`, importing a type from a file inside `dist`, such as `jods/dist/element/index`, no longer works. Import it from `jods/element`. |
| 4.9.1 | A store saved with `jods/persist/session` or `jods/persist/indexeddb` stays in memory until you call the function that `persist()` returns: about 8 kB for a small one. This only matters if your app makes many such stores. In TypeScript, two rare things no longer compile: an interface that extends an element and another type with `remove(this: …)`, and a type test that also compares the `this` of `remove`. |
| 4.10 | `aria-expanded=${false}` in `jods/html` and `jods/h` writes `aria-expanded="false"`, and `true` writes `"true"`. Before, `false` removed the attribute. CSS such as `[aria-expanded]` now needs the value: `[aria-expanded="true"]`. This is so for every `aria-` attribute: `aria-current=${here && "page"}` now writes `"false"` too. To remove it, write `here ? "page" : null`. |
| 4.10 | In React, `usePersist()` says `isLoading: true` on the server too. So with `if (isLoading) return <p>Loading…</p>`, the HTML from the server is that text, and not your start values. |

**Better in 4.9, with nothing to change:**

- With `jods/persist/local`, two tabs can change different items of one list, and both changes stay. One change can still be lost if both change the same item or both add one, if one tab adds, removes or moves an item in front of the one that the other changes, or if both save at the same moment. [Details](./state-persistence#two-tabs-with-jodspersistlocal)
- In development, `persist(storage, [a, b], { key })` says when two of its stores have [the same key](./state-persistence#multiple-stores) with different values. Only one of the two is saved.
- The package has 41 type files instead of 263. The types are the same.
- From 4.9.1 on, a page shown again after the Back button takes what the next page saved, also with `jods/persist/session`, `jods/persist/indexeddb` and the full `jods/persist`, [but not in every case](./state-persistence#what-is-saved). `batch()` is faster, and so is each write after the first `batch()`.

## From version 3 {#from-version-3}

**Did you use `sync` with `sensitiveKeys`, `allowPaths` or `validateSchema`?** Before version 4 they were ignored, so private keys may have been sent. If a password or token was in such a store, change it. [Details](https://github.com/clamstew/jods/issues/340)

Do the parts for version 4 above, and look for what you use:

| You use | What changed |
| --- | --- |
| `persist` | Nothing is saved until the app changes the store. The first load no longer writes the defaults. |
| `persist` with async storage | What the app writes while loading is merged into the stored value. If you show placeholder values, `await persist()` first. |
| `persist` with `allowList`, `denyList`, `sensitiveKeys` or `persistenceFilter` | They also apply inside arrays. A filter that lists the keys to keep must check `path` too. |
| `createAPIStorage`, `createEncryptedStorage`, `createFallbackStorage` | A read that fails throws, and no longer returns `null`. `persist()` passes the error to `onError`. |
| `jods/zod` | It now really checks data in ES modules, so it can reject data that passed before. Zod must be installed. |
| `JodsElement` with your own `signal` | Rename it. `this.signal` is now an `AbortSignal` that ends when the element leaves the page. |
| Your own elements in a `jods/html` template | They get their props before `connectedCallback()` runs, not after. |
| `sync` with `throttleMs` | It now works. Before, it was ignored. |
| `isBatchActive` from `jods` | Import it from `jods/batch`. |
| A name as the last argument of `batch()` or `beginBatch()` | Leave it out. It did nothing. |

Some internal functions are no longer exported. The [changelog](https://github.com/clamstew/jods/blob/main/CHANGELOG.md) lists those, and everything else.

## From version 2 {#from-version-2}

Do the steps for version 3, and import `batch` from `jods/batch`. It is no longer a method of the store.

```js
// Before
cart.batch(() => {
  cart.items = [];
  cart.coupon = "";
});

// Now
import { batch } from "jods/batch";

batch(cart, () => {
  cart.items = [];
  cart.coupon = "";
});
```

`cart.beginBatch()` and `cart.commitBatch()` become `beginBatch(cart)` and `commitBatch()`, from the same place.

## From version 1 {#from-version-1}

`history`, `persist` and `sync` moved to `jods/history`, `jods/persist` and `jods/sync`. See [the old page about version 2](./migration-2.0.md), then do the steps above.
