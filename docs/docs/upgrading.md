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
| `todos.getState()` | `json(todos)`. It is a copy, and a `Date` in it comes out as text. Read that from the store, `todos.due` |
| `createDebugger()` of `jods/react` | Nothing. It only drew an empty `<div>`. To go back and forth through changes, use [`history()`](./time-travel-debugging) |

```js
// version 6
todos.subscribe(() => console.log(todos.count));
```

```js
// 7.0
import { onUpdate } from "jods";
onUpdate(todos, () => console.log(todos.count));
```

`onUpdate(plain, fn)` runs `fn` once. If `fn` throws, `onUpdate()` throws at once. Version 6 logged the error instead. Pass a store from `store({ ... })`.

```js
// version 6: logs the error
onUpdate({ count: 0 }, () => {
  throw new Error("no");
});
```

A later `onUpdate()` run that reads nothing follows the whole store. In version 6 it kept the keys from the run before.

```js
// 7.0
import { flush, onUpdate, store } from "jods";

const todos = store({ a: 0, b: 0 });
let paused = false;
let runs = 0;
onUpdate(todos, () => {
  runs++;
  if (paused) return;
  void todos.a;
});
paused = true;
todos.a = 1;
flush();
todos.b = 1; // runs the callback
flush();
```

### These give no error {#no-error}

| You have | What changes in 7.0 |
| --- | --- |
| A line that needs what a subscriber did for the line before it | The subscriber has not run yet. Call `flush()` from `jods` in between. It runs all subscribers and draws all elements at once. Tests need this most |
| `todos.count = 1; stop();` | The subscriber does not hear of that change any more. If it should, call `flush()` before `stop()` |
| `try { todos.count = 1 } catch …`, for an error in a subscriber | The assignment no longer throws it. It is in the console, and the other subscribers run |
| Two subscribers that write what the other reads | Stops after 100 rounds in one flush, shared by those subscribers, and prints a console.error. In version 6 they stopped without a message |
| An `onUpdate()` run that reads nothing, as in `if (paused) return` | It follows the whole store, so a later write still runs it. In version 6 a later run like that kept the keys it had read before |
| `store = todos` or `stores = [todos]` in an element | Delete it. An element follows what its `render()` reads |
| A plain variable in `render()`, as in `if (!ready) return null` | If `render()` reads nothing from a store, nothing draws it again. Put `ready` into a store, or call `this.update()` |
| A `render()` that writes a store key it read, sets an observed attribute, or calls `this.update()` | It paints at most 3 times. In version 6 it painted once. In development, a store key that `render()` writes shows `[jods] render() changes "n", which it also reads, each time it runs. It ran twice and then stopped, so it has not seen its last change. Write it only when it has to change.` |
| `render()` that keeps asking to draw | It paints at most 3 times. In version 6 it stopped after 8 paints, and the console showed `[jods/element] render spin cap`. Version 7 has no warning in production. The development build shows `[jods] render() asks for a new drawing each time it runs: with this.update(), or by setting an attribute of observedAttributes. It ran twice and then stopped.` |
| `store = other`, with a store from another library | It is not followed any more. [Listen to it yourself](#other-store) |
| `static hydrate = true` | Delete it. With `html` from `jods/html/hydrate`, each element takes over the HTML that is there |
| A composite attribute in `jods/html`, as in `class="row ${names}"` | Objects, arrays and Dates in that attribute cache their last string. A Date changed in place now updates the attribute. If something outside jods changes `class` and the bound array has not changed, jods no longer puts the class back |
| A Symbol used as text in `jods/html` | It shows as `Symbol(description)` instead of throwing |
| `batch()`, so that subscribers run once | Not needed for that any more. New: when it returns, the page is drawn too. So use it where the next line needs the new page, for example to focus a new field |
| `batch(store, fn)` and `beginBatch(store)` | `batch(fn)` and `beginBatch()`. The store argument is gone |
| `useJods()` or `onUpdate()` that reads one item of a list | It runs when any place of that list changes, so a little more often |
| `jobs.shift() === job`, or `structuredClone(jobs.shift())` | What `shift()`, `pop()` and `splice()` give out is still a part of the store, as `jobs[0]` is. You can change it and put it back. Compare an `id`, and take `json(row)` for a copy |
| `store()` with a nested Proxy whose traps throw | In the production build, `store()` returns. The error comes from the first use of the store |

In production, `store()` copies the root properties and waits for the first use to inspect the nested state as it exists then. A read, a write, listing keys, `in`, `onUpdate()`, `json()`, and a `batch()` that uses the store each count as that use. Errors from reading the root properties still occur in `store()`. If the inspection throws, a later read, write, key listing, `in`, `onUpdate()`, `json()`, or `batch()` that uses the store throws that error until the state can be inspected. The store never runs half-initialized. Once inspection succeeds, frozen or sealed parts are copied and nested stores are linked. Getters on array indexes, and on frozen or sealed objects, run at first use; getters on other objects don't. When jods runs from source, `store()` warns about a nested value that JSON cannot hold, such as a `Map` or a `Set`, and it does not throw for that value. A nested trap, or an array index that the check reads, can throw, and then `store()` throws. The published development builds (`dist/*.dev.js` and `dist/*.dev.cjs`) of `jods` and `jods/web` run the same check before they create the store. They warn, and they do not throw for a `Map` or a `Set`. If that check throws, the development build ignores the error and creates the store. Production builds leave the check out and do not warn.

In the development build, `store()` looks at the new store, and that look is the first use. If the inspection throws, that look does not throw it on.

Before, in version 6, `store()` returned, and reading another key did not inspect the nested Proxy. Listing its keys did:

```js
const rows = new Proxy({ a: 1 }, {
  ownKeys() { throw new Error("bad rows"); },
});
const todos = store({ rows, count: 0 });
todos.count; // 0
Object.keys(todos.rows); // throws
```

In 7.0, the production build inspects on the first read:

```js
const rows = new Proxy({ a: 1 }, {
  ownKeys() { throw new Error("bad rows"); },
});
const todos = store({ rows, count: 0 });
todos.count; // throws
```

A run that reads nothing follows the whole store.
In version 6 a later run that returned early kept the keys from the run before:

```js
import { flush, onUpdate, store } from "jods";

const todos = store({ a: 0, b: 0 });
let paused = false;
onUpdate(todos, () => {
  if (paused) return;
  void todos.a;
});
paused = true;
todos.a = 1;
flush();
todos.b = 1; // 7.0 runs the callback. In version 6 it did not
flush();
```

A later run that reads a key follows only what it reads again. On 6.2.6 and on 7.0, a later run that reads only `a` does not hear of `b`.

```js
// version 6
import { onUpdate, store } from "jods";

const todos = store({ a: 0, b: 0 });
let later = false;
let runs = 0;
onUpdate(todos, () => {
  runs++;
  void todos.a;
  if (!later) void todos.b;
});
later = true;
todos.a = 1;
todos.b = 1; // does not run the callback: this run reads only a
```

```js
// 7.0
import { flush, onUpdate, store } from "jods";

const todos = store({ a: 0, b: 0 });
let later = false;
let runs = 0;
onUpdate(todos, () => {
  runs++;
  void todos.a;
  if (!later) void todos.b;
});
later = true;
todos.a = 1;
flush();
todos.b = 1; // does not run the callback: this run reads only a
flush();
```

### `batch()` and `beginBatch()` take no store {#batch-no-store}

In version 6, `batch()` and `beginBatch()` took a store. That argument was only checked. It had to be a store root. One batch already covered every store written in it. The TypeError `batch expects a jods store root` is gone. `commitBatch()` never took a store.

The development build of `jods/batch` checks `batch()`. Calling `batch(store, fn)` then throws `TypeError: batch() takes only a function: use batch(fn)`. The production build skips the check, so it adds 0 B. `batch(store, fn)` uses the store as the function. A store is not a function, so the call throws a TypeError. The function passed after the store does not run. `beginBatch(store)` ignores the store and opens a batch.

```js
// version 6
batch(cart, () => {
  cart.items = [];
});
beginBatch(cart);
```

```js
// 7.0
batch(() => {
  cart.items = [];
});
beginBatch();
```

### Skip the first run {#skip-first}

`onUpdate()` always runs once at the start, because that run shows what it reads:

```js
import { json, onUpdate, store } from "jods";

const form = store({ name: "" });

let started = false;
onUpdate(form, () => {
  const data = json(form); // also in the first run, so that it is followed
  if (started) send(data);
});
started = true;
```

### A store from another library {#other-store}

```js
import { JodsElement } from "jods/element";
import { html } from "jods/html";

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

7.0 ships `jods/live` for saving and sharing. A store that is only on this device uses `persist(store, key)` from `jods/live`. `{ persist }` from `jods/live` adds 7.01 kB (7,013 B) on top of `{ store }` (2,522 B). The small `jods/persist` added 1.87 kB. `{ persist, sync }` from `jods/live` adds 7.76 kB (7,760 B) on top of `{ store }`.

| In 6.x | In 7.0 |
| --- | --- |
| `persist(todos, "todos")` from `jods/persist/local` | The same from `jods/live` |
| `jods/persist/session` | `persist(todos, "todos", sessionStorage)` from `jods/live`. The saved keys are in `sessionStorage` |
| `jods/persist/indexeddb`, or a storage from `jods/persist/adapters` | `localStorage`, if it is less than 5 MB. For your own server, `sync()`. There is no migration for IndexedDB or a custom adapter |
| `persist(localStorage, [user, cart], { key })` from `jods/persist` | `persist(user, "user")` and `persist(cart, "cart")`. There is no migration for several stores under one key |
| `usePersist()` | `persist()` next to the store. If your server makes the HTML: `useEffect(() => persist(todos, "todos"), [])` |
| `include`, `exclude`, `filter` from `jods/persist/filter`, `NEVER_PERSIST` | A store of its own for [what should not be saved](./guides/save-and-share#on-this-device) |
| `getPersisted()` | Read the saved JSON: `JSON.parse(localStorage.getItem("todos"))` |
| `isPersistAvailable()` | [`open`](./guides/save-and-share#on-this-device) of what `persist()` gives back is `false` while nothing can be saved |
| `version` and `migrate` | [Change the data](./guides/save-and-share#on-this-device) after `persist()`. If `version` is in the saved JSON, delete that key after you take the data over |
| `validate` | Put the start values into a function, and check after `persist()`: `if (!Array.isArray(board.cards)) Object.assign(board, start())` |
| The copy of damaged data, `todos.backup` | `persist()` first copies a damaged line to `<key>.backup`, then reports it through `onError`. The copy key is the persist key plus `.backup`, with no `jods:` prefix. Read it with `localStorage.getItem("todos.backup")`. Only the first backup is kept. This covers bad JSON, and JSON that is not a saved line, including `{}`, a bad `ops` list, a `done` that is not a list, and `{"of":123}`. A damaged line is backed up whenever applying it fails, including a line such as `{"all":1,"ops":0}`. It does not write over the damaged line until something changes. If the backup itself cannot be written, `onError` first receives that write `Error`, then the `Error` for the damaged line, and the damaged line stays. Later changes are still saved. |
| No key, as in `persist(todos)` | A key is needed. Version 6 took `"jods"`. `persist(todos, "jods")` from `jods/live` does not load that JSON. [Take it over](#saved-data) |
| `debounceMs`, `throttleMs` | Nothing. It is saved when the code that changes something is done |
| `onError` | `persist(todos, "todos", localStorage, onError)` from `jods/live`. `onError` is `onError?: (error: Error) => void`. At runtime it always receives an `Error` when a saved line is damaged. If the backup itself cannot be written, it first receives that write `Error`, then the `Error` for the damaged line. If `onError` throws, the other saved lines still load. [`open`](./guides/save-and-share#on-this-device) of what `persist()` gives back is `false` while nothing can be saved |
| `clearPersisted()` | Take out the keys that begin with `jods:` and end with `/todos`, take out `todos.backup` too, then `location.reload()`. If the same click changes data too, call `flush()` first |
| A test in Node that saves | It needs a page, for example from `jsdom` or `linkedom`. Where there is no `document`, `persist()` does nothing |
| `sync(socket, todos)` from `jods/sync`, and a server that passes messages on | `sync(todos, "/live")` on the page, and `serve(todos, socket)` from `jods/live/server` on the server |
| `protect`, `allowKeys`, `validateSchema` | [`canWrite`](./guides/save-and-share#who-may) on the server. What others should not see goes into another store |
| `sync(new BroadcastChannel("todos"), todos)`, `syncWithBroadcastChannel()` | `persist()` alone does that, or `sync(todos, new BroadcastChannel("todos"))` |
| `createEncryptedStorage()` | There is no replacement |

One call of 6.x with `validate` and `onError`, written for 7.0:

```js
import { flush, store } from "jods";
import { persist } from "jods/live";

const start = () => ({ cards: [], view: "board" });
const board = store(start());

const saved = persist(board, "board"); // was: persist(board, "board", { validate, onError, debounceMs: 300 })
if (globalThis.document) {
  const old = localStorage.getItem("board");
  if (old) {
    try {
      const data = JSON.parse(old);
      const gone = data["jods.gone"];
      delete data["jods.gone"];
      Object.assign(board, data); // replaces nested objects. In 6.x, persist() merged them
      const drop = (into, gone) => {
        if (into === null || typeof into !== "object" || gone === null || typeof gone !== "object") return;
        for (const key of Object.keys(gone)) {
          if (gone[key] === true) delete into[key];
          else drop(into[key], gone[key]);
        }
      };
      drop(board, gone);
      if (Array.isArray(board.cards)) {
        flush();
        if (saved.open) localStorage.removeItem("board");
      }
    } catch {}
  }
}
if (!Array.isArray(board.cards)) Object.assign(board, start()); // was: validate. If cards is not a list, the start values come back
// was: onError. In render(): saved.open ? "" : "Not saved"
```

#### What version 6 has saved {#saved-data}

`persist()` from `jods/live` does not load what version 6 saved as JSON under the same key. Two stores that were saved under one key, and what `jods/persist/indexeddb` or a custom adapter saved, are not loaded either. There is no migration for those, and none for several stores under one key. `createEncryptedStorage()` has no replacement. If you used `version`, the store has it as a key now: delete `version` after you take the data over. A key that the code begins with and somebody has deleted stays away after a reload. In version 6 it came back. If you saved with `sessionStorage`, read and remove the old key there.

This takes over what version 6 or the small `jods/persist` has saved, once:

```js
import { flush, store } from "jods";
import { persist } from "jods/live";

const todos = store({ list: [], title: "" });

const saved = persist(todos, "todos");

if (globalThis.document) {
  const old = localStorage.getItem("todos"); // the key you gave to persist()
  if (old) {
    try {
      const data = JSON.parse(old);
      const gone = data["jods.gone"];
      delete data["jods.gone"];
      Object.assign(todos, data); // replaces nested objects. In 6.x, persist() merged them
      const drop = (into, gone) => {
        if (into === null || typeof into !== "object" || gone === null || typeof gone !== "object") return;
        for (const key of Object.keys(gone)) {
          if (gone[key] === true) delete into[key];
          else drop(into[key], gone[key]);
        }
      };
      drop(todos, gone);
      flush();
      if (saved.open) localStorage.removeItem("todos");
    } catch {}
  }
}
```

**Better in 7.0, with nothing to change:**

- `store` is a fifth smaller, and a page with components and templates 9%. With undo it is as big as before.
- An error in one subscriber no longer keeps the others from running.
- What one click changes is drawn once, without `batch()`.
- In React and Preact, `useJods(todos)` gives the same objects until something changes that the component reads. So an effect with `[rows]` that sets state does not run without end any more.
- A page that the browser translates goes on changing. In version 6 its texts stood still from then on.
- `rows.sort((a, b) => a.total - b.total)` works when `total` is a `computed()` in each row.
- `i18n(settings, { en, es: () => import("./es.json") })` loads a language when somebody asks for it, and the texts are not in the store any more. The old form works too. See [Localization](./i18n).
- Undo takes back only what was done on this page, not what came from other tabs or people.
- Two tabs can change the same list at the same moment, and both changes stay. In version 6 one of them could be lost. Every object in a shared list needs its own id. Without ids, a change writes the whole list, so each row stays once and the later write wins.

## From version 5 {#from-version-5}

Most code for version 5 works as it is. `onUpdate()` now follows only what it reads, the same rule as `computed()` and `JodsElement`. A callback that reads nothing still hears of every change. The change gives no error: some callbacks simply run less often.

These changes came with 6.0. What it changed in `jods/persist` and `jods/sync` does not matter any more: [both are new](#save-and-share).

| Change | What changed in 6.0 |
| --- | --- |
| 1. `onUpdate()` follows only what it reads | In 5.x it heard every write below a root key it took. From 6.0 it hears only what it reads. No error. Patterns below. |
| 2. Change-based `History` | Full snapshots and `entries` are gone. Removed APIs, own methods, one turn per undo step, and in-place `Date` rules. See [below](#change-based-history). |
| 3. `diff` comes from `jods/diff` | Import `diff` and `DiffResult` from `jods/diff`, not from `jods`. |
| 4. `jods/context` is removed | Share state with a prop, `ancestor()`, an imported module store, or `@lit/context`. See below. |

In 5.x, a subscriber that took a list or an object heard of every write below that root key. From 6.0 on, it hears only of the values it read while the callback ran.

Look for these patterns. The tracking ones give no error:

| You write | What changed in 6.0 |
| --- | --- |
| `onUpdate(s, () => scheduleRender(s.rows))`, or `const rows = s.rows; setTimeout(() => rows[0].n, 0)` | The callback took the list and read the row later. A write to `s.rows[0].n` no longer runs it. Read the values you need during the callback: `onUpdate(s, () => scheduleRender(s.rows[0].n))`. |
| `computed(() => s.items)` that returns the list without reading its items | `push()`, `sort()` and a write to a row no longer change that computed value. Read the items, or read `s.items.length` if that is what you need. |
| `{ ...s.obj }` | A write further inside, such as `s.obj.deep.x = 2`, no longer runs the callback. Read `s.obj.deep.x`, or use `json(s.obj)`. |
| `Object.keys(s.map)` | A new value of an existing key, such as `s.map.a = 2`, no longer runs it. Adding or removing a key still does. |
| `void outer.inner` | A write inside the nested store, such as `inner.v = 2`, no longer runs it. Read `outer.inner.v`, or read nothing if you want every change. |
| `entry.diff`, `history.entries`, `getEntries()`, or `getCurrentIndex()` | Gone. Use `h.currentIndex` and `h.length`. See [below](#change-based-history). |

Importing `diff` or `DiffResult` from the main `jods` entry fails. Import them from `jods/diff`.

These still hear of every change in what they copy: a callback that reads nothing (`onUpdate(s, () => save())`), `json(s)`, and `JSON.stringify(s.rows)`.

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
| After 6.0 | `onUpdate()` returns a function with `Symbol.dispose`, so `using stop = onUpdate(store, …)` stops at the end of the block. |
| After 6.0 | Without a selector, `useJods(store)` re-renders only when a value the component read has changed. |
| 6.1 | `ancestor()` throws when no parent matches. Pass `{ optional: true }` to get `null`. Prefer `const { tabs } = ancestor(this, XTabs);`. |
| After 6.1 | Nested reads in `useJods()` follow the same rule as `computed()` and `onUpdate()`. Reading `user.name` from the value it returns does not re-render when `user.age` changes. `useJods` from `jods/preact` follows the same rule, so it no longer re-renders after every store change. |

## From version 4 {#from-version-4}

Look for what you use:

| You use | What changed |
| --- | --- |
| `onUpdate(cart, (state, previous) => …)`, or the same with `cart.subscribe()` | The function gets no arguments. Read from the store: `onUpdate(cart, () => show(cart.total))`. To compare with the state before, see [below](#compare). |
| `cart.setState({ … })` | It is gone. Write the keys, `cart.note = "Gift"`, or several with `Object.assign(cart, { … })`. One turn is already one undo step; across turns use `history(store, { throttleMs })`. Leave out `computed()` keys: writing one throws. |
| `jods/remix` or `jods/react-router` | Both are gone. Use the loaders and actions of your framework, and a plain `store()` with `jods/react`: [what to use now](./guides/remix-react-router#from-version-4). |
| `back()`, `forward()`, `canBack` or `canForward` of `history()` | They are gone. `undo()`, `redo()`, `canUndo` and `canRedo` do the same. |
| The same function given to `onUpdate()` twice | It now runs twice, and each call returns its own function to stop it. Before, the second call added nothing. |
| `key=${…}` on an element inside other markup | With a new key, jods now makes that element again, so typed text in it is gone. Before, it was only an attribute. If you need the attribute, call it `data-key`. |
| `json(store)` in `render()` | The element now follows the store, and renders after every change to it. [What to do instead](./guides/performance-best-practices) |
| A store inside another store | What listens to the outer store, such as `history`, now also notices changes that you make through the inner one. |

TypeScript shows the first four as errors, but not a function whose parameter is optional. In JavaScript, search for `jods/remix`, `jods/react-router`, `setState(`, `onUpdate(`, `subscribe(`, `.back(`, `.forward(`, `canBack` and `canForward`.

:::warning A function that only passes the state on does not throw

`onUpdate(cart, state => localStorage.setItem("cart", JSON.stringify(state)))` now saves the word `undefined` in place of the data, without an error. Write `JSON.stringify(json(cart))`, or use [`persist`](./guides/save-and-share). In development, the console names the mistake. A function that reads `state.count` throws when it runs.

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

- One object in two places, as after `list.selected = list.rows[0]`: a change to one shows in the other, also in `json()`. In a store that is saved or shared, they are two objects, so [keep the id](./faq#selected-item).
- `value=${…}` works on a `<textarea>` and a `<select>`. For a `<select>` in a form with `reset()`, use [`?selected=`](./faq#forms) on the options.
- An `onUpdate()` that reads only a `computed()` runs only when its value changes.
- A getter in a store, `get total() { … }`, stays up to date. Before, it kept its first value. `json(cart)` has its value, and `JSON.stringify(cart)` leaves it out, as with `computed()`. In an object further inside, such as a row, it becomes a plain value after a reload or an undo, and with `jods/live` it is gone, so use a function there.

## Within version 4 {#within-4}

These small changes can matter if you come from an earlier 4.x:

| From | What changed |
| --- | --- |
| 4.1 | `render()` gets the element as its argument. If yours has an optional parameter of its own, such as `render(force = false)`, read that value from `this` instead. |
| 4.3 | `@submit` in `jods/html` no longer reloads the page, unless the form has an `action` or a `method`. To get the reload back, write `action=""`. |
| 4.4 | `static styles` is now the CSS of the shadow root. If yours means something else, rename it. |
| 4.6 | In `jods/history`, `undo()`, `redo()`, `canUndo` and `canRedo` replace `back()`, `forward()`, `canBack` and `canForward`. The old names worked until version 5. |
| 4.6 | `onrender()` runs after each render. If your component already has a method or a prop with that name, rename it. |
| 4.7 | In `jods/history`, what someone types into a field is one step, not one per letter. `throttleMs` works as before. For one step per letter, call `flush()` after each write. |
| 4.8 | `diff()` gives `{ __old, __new }` when a list becomes an object, or an object a list. Before, it listed the keys of both. |
| 4.9 | With `moduleResolution: node10`, importing a type from a file inside `dist`, such as `jods/dist/element/index`, no longer works. Import it from `jods/element`. |
| 4.9.1 | In TypeScript, two rare things no longer compile: an interface that extends an element and another type with `remove(this: …)`, and a type test that also compares the `this` of `remove`. |
| 4.10 | `aria-expanded=${false}` in `jods/html` and `jods/h` writes `aria-expanded="false"`, and `true` writes `"true"`. Before, `false` removed the attribute. CSS such as `[aria-expanded]` now needs the value: `[aria-expanded="true"]`. This is so for every `aria-` attribute. `aria-current=${here && "page"}` now writes `"false"` too. To remove it, write `here ? "page" : null`. |

**Better in 4.9, with nothing to change:**

- The package has 41 type files instead of 263. The types are the same.
- `batch()` is faster, and so is each write after the first `batch()`.

## From version 3 {#from-version-3}

**Did you use `sync` with `sensitiveKeys`, `allowPaths` or `validateSchema`?** Before version 4 they were ignored, so private keys may have been sent. If a password or token was in such a store, change it. [Details](https://github.com/clamstew/jods/issues/340)

Do the parts for version 4 above, and look for what you use:

| You use | What changed |
| --- | --- |
| `jods/zod` | It now really checks data in ES modules, so it can reject data that passed before. Zod must be installed. |
| `JodsElement` with your own `signal` | Rename it. `this.signal` is now an `AbortSignal` that ends when the element leaves the page. |
| Your own elements in a `jods/html` template | They get their props before `connectedCallback()` runs, not after. |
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

batch(() => {
  cart.items = [];
  cart.coupon = "";
});
```

`cart.beginBatch()` and `cart.commitBatch()` become `beginBatch()` and `commitBatch()`, from the same place. In 7.0, `batch()` and `beginBatch()` take no store.

## From version 1 {#from-version-1}

`history` moved to `jods/history`. See [the old page about version 2](./migration-2.0.md), then do the steps above.
