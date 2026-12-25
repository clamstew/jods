---
title: Upgrading to version 5
description: What to change when you move an app to jods 5
---

# Upgrading to version 5

```bash
npm install jods@5
```

Most code for version 4 works as it is. Three things are gone: the arguments of `onUpdate()`, `store.setState()`, and the old names in `jods/history`. In return, a row on the page takes less than a third of the memory it takes with 4.9, and `store`, `jods/element` and `jods/html` together are about 10% smaller.

## From version 4 {#from-version-4}

Look for what you use:

| You use | What changed |
| --- | --- |
| `onUpdate(cart, (state, previous) => …)`, or the same with `cart.subscribe()` | The function gets no arguments. Read from the store: `onUpdate(cart, () => show(cart.total))`. To compare with the state before, see [below](#compare). |
| `cart.setState({ … })` | It is gone. Write the keys, `cart.note = "Gift"`, or several with `Object.assign(cart, { … })`. For one run of `onUpdate()` and one undo step, put that into [`batch()`](./batch). Leave out `computed()` keys: writing one throws. `setState()` of `defineStore()` in `jods/remix` and `jods/react-router` stays. |
| `back()`, `forward()`, `canBack` or `canForward` of `history()` | They are gone. `undo()`, `redo()`, `canUndo` and `canRedo` do the same. |
| The same function given to `onUpdate()` or `subscribe()` twice | It now runs twice, and each call returns its own function to stop it. Before, the second call added nothing. |
| `key=${…}` on an element inside other markup | With a new key, jods now makes that element again, so typed text in it is gone. Before, it was only an attribute. If you need the attribute, call it `data-key`. |
| `json(store)` or `store.getState()` in `render()` | The element now follows the store, and renders after every change to it. [What to do instead](./guides/performance-best-practices) |
| A store inside another store | What listens to the outer store, such as `history` and `jods/persist/local`, now also notices changes that you make through the inner one. |

TypeScript shows the first three as errors, but not a function whose parameter is optional. In JavaScript, search for `setState(`, `onUpdate(`, `subscribe(`, `.back(`, `.forward(`, `canBack` and `canForward`.

:::warning A function that only passes the state on does not throw

`cart.subscribe(state => localStorage.setItem("cart", JSON.stringify(state)))` now saves the word `undefined` in place of the data, without an error. Write `JSON.stringify(json(cart))`, or use [`persist`](./state-persistence). In development, the console names the mistake. A function that reads `state.count` throws when it runs.

:::

### Compare with the state before {#compare}

Keep the last `json()`:

```js
import { diff, json, onUpdate } from "jods";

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
| 4.10 | `createCookieStorage` in `jods/remix` and `jods/react-router` saves each key separately, and the cookie now begins with `jods-keys:`. Old cookies are still read. Read with the key you wrote with. Your own code that reads the cookie, and servers still on 4.9, do not understand the new form. |

**Better in 4.9, with nothing to change:**

- With `jods/persist/local`, two tabs can change different items of one list, and both changes stay. One change can still be lost if both change the same item or both add one, if one tab adds, removes or moves an item in front of the one that the other changes, or if both save at the same moment. [Details](./state-persistence#two-tabs-with-jodspersistlocal)
- In development, `persist(storage, [a, b], { key })` says when two of its stores have [the same key](./state-persistence#multiple-stores) with different values. Only one of the two is saved.
- The package has 41 type files instead of 263. The types are the same.
- From 4.9.1 on, a page shown again after the Back button takes what the next page saved, also with `jods/persist/session`, `jods/persist/indexeddb` and the full `jods/persist`, [but not in every case](./state-persistence#what-is-saved). `batch()` is faster, and so is each write after the first `batch()`.

## From version 3

**Did you use `sync` with `sensitiveKeys`, `allowPaths` or `validateSchema`?** Before version 4 they were ignored, so private keys may have been sent. If a password or token was in such a store, change it. [Details](https://github.com/clamstew/jods/issues/340)

Do the parts for version 4 above, and look for what you use:

| You use | What changed |
| --- | --- |
| `persist` | Nothing is saved until the app changes the store. The first load no longer writes the defaults. |
| `persist` with async storage | What the app writes while loading is merged into the stored value. If you show placeholder values, `await persist()` first. |
| `persist` with `allowList`, `denyList`, `sensitiveKeys` or `persistenceFilter` | They also apply inside arrays. A filter that lists the keys to keep must check `path` too. |
| `createAPIStorage`, `createEncryptedStorage`, `createFallbackStorage` | A read that fails throws, and no longer returns `null`. `persist()` passes the error to `onError`. |
| `jods/remix` or `jods/react-router` | On the server, each request has its own state. `getState()`, `setState()` and `store.store` throw there, and in tests without a DOM. Use what the loader or action returns. |
| An `action` in `jods/remix` or `jods/react-router` | What it sets is gone at the next request. Save it in the handler, and return it from the `loader`. |
| A route that adds data to a loader's result | Keep the whole result: `{ ...(await user.loader(args)), posts }`. If you pick single stores out of it, the page shows the defaults. |
| `j` or `jod` from `jods/remix` or `jods/react-router` | Import them from `jods/zod`. |
| `jods/zod` | It now really checks data in ES modules, so it can reject data that passed before. Zod must be installed. |
| `JodsElement` with your own `signal` | Rename it. `this.signal` is now an `AbortSignal` that ends when the element leaves the page. |
| Your own elements in a `jods/html` template | They get their props before `connectedCallback()` runs, not after. |
| `sync` with `throttleMs` | It now works. Before, it was ignored. |
| `isBatchActive` from `jods` | Import it from `jods/batch`. |
| A name as the last argument of `batch()` or `beginBatch()` | Leave it out. It did nothing. |

Some internal functions are no longer exported. The [changelog](https://github.com/clamstew/jods/blob/main/CHANGELOG.md) lists those, and everything else.

## From version 2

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

## From version 1

`history`, `persist` and `sync` moved to `jods/history`, `jods/persist` and `jods/sync`. See [the old page about version 2](./migration-2.0.md), then do the steps above.
