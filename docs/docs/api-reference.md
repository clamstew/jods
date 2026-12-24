---
sidebar_position: 2
---

# 📚 🐿️ 🦆 API Reference

jods provides a small but powerful API for state management.

## 🧰 Core Functions

### 📦 `store(initialState)`

Creates a reactive store with the provided initial state.

**Parameters:**

| Name           | Type     | Description                        |
| -------------- | -------- | ---------------------------------- |
| `initialState` | `Object` | Initial state object for the store |

**Returns:** A reactive store object that can be modified directly

**Example:**

```js
import { store } from "jods";

const counter = store({ count: 0 });
console.log(counter.count); // 0

counter.count = 1; // Updates the store
console.log(counter.count); // 1
```

### 📷 `json(store)`

Returns a plain JSON snapshot of the store, evaluating all computed properties. Deleted keys are omitted, including keys whose signals are still tombstoned for subscriber rebind. Idle `__del` tombstones are pruned when no subscriber still holds the key (including after unsubscribe), so dynamic key churn stays bounded.

Snapshots are **cached** and use **structural sharing**: after a write, unchanged nested objects keep the same identity as in the previous snapshot, and repeated `json(store)` with no writes returns the same root object. Stores with `computed()` re-evaluate those properties on each call, including when only a foreign store changed, and still return the same root object when the computed values are unchanged. Treat snapshots as read-only. Mutating a shared subtree can affect later snapshots.

**Parameters:**

| Name    | Type     | Description                         |
| ------- | -------- | ----------------------------------- |
| `store` | `Object` | A jods store created with `store()` |

**Returns:** A plain JavaScript object containing the store's state

**Example:**

```js
import { store, json, computed } from "jods";

const user = store({
  firstName: "Pip",
  lastName: "Hazel",
  meta: { role: "squirrel" },
});

// Add a computed property
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

// Get a JSON snapshot
const snapshot = json(user);
console.log(snapshot);
// { firstName: 'Pip', lastName: 'Hazel', meta: { role: 'squirrel' }, fullName: 'Pip Hazel' }

user.firstName = "Michael";
const next = json(user);
// next.meta === snapshot.meta (unchanged subtree reused)
```

### 👂 `onUpdate(store, callback)`

Registers a callback function that is triggered whenever the store changes.

`onUpdate` is a thin wrapper around `store.subscribe()`. The callback receives `(newState, oldState)` snapshots. Top-level `computed()` keys on those snapshots are **evaluated values**, matching direct proxy reads such as `store.total`. Nested `computed()` keys are not walked on `onUpdate` snapshots; use `json(store)` when you need nested computed values evaluated. Plain function properties are left as functions and are not invoked. `getState()` stays raw and may still hold computed wrapper functions.

**Parameters:**

| Name       | Type       | Description                                                                   |
| ---------- | ---------- | ----------------------------------------------------------------------------- |
| `store`    | `Object`   | A jods store created with `store()`                                           |
| `callback` | `Function` | Function called when the store state changes with both new and previous state |

**Returns:** Unsubscribe function that can be called to stop listening for updates

**Dependency tracking:** Snapshot evaluation does not subscribe the callback. jods tracks properties the callback reads on the **live store proxy**. Reading `newState.total` uses the evaluated snapshot value, but it does not subscribe to foreign stores that the computed depends on. A bare `onUpdate(analytics, () => ...)` that never reads `analytics.total` on the proxy will not fire when those foreign stores change. To react to cross-store computed updates, read the computed on the proxy inside the callback (`analytics.total`).

**Foreign-store `prev` caveat:** `prev` is the last delivered snapshot for this callback. If the callback does not read the computed on the proxy, foreign-store writes do not notify it. After a later own-store write, `prev.total` is the value from that last delivered snapshot. It does not include intervening foreign-store updates.

**Example:**

```js
import { store, onUpdate, diff } from "jods";

const counter = store({ count: 0 });

// Subscribe to changes with access to both new and old state
const unsubscribe = onUpdate(counter, (newState, oldState) => {
  console.log("Changed from", oldState.count, "to", newState.count);

  // You can directly use diff to track changes
  const changes = diff(oldState, newState);
  console.log("Changes:", changes);
});

counter.count = 1; // Logs changes and diff information

// To stop listening for updates
unsubscribe();
```

```js
import { store, computed, onUpdate } from "jods";

const orders = store({ subtotal: 200 });
const analytics = store({ total: 0 });
analytics.total = computed(() => orders.subtotal * 1.1);

onUpdate(analytics, (snap) => {
  console.log(snap.total); // 220, not the raw computed wrapper
});

// Foreign-store writes notify this callback because it reads the proxy:
onUpdate(analytics, () => {
  console.log(analytics.total);
});
```

### 🧮 `computed(fn)`

Creates a computed property that automatically updates when its dependencies change. When `computed()` is part of the object passed to `store()`, TypeScript infers that key as a required readonly property of the computed return type (`number`, `string`, and so on). Writes such as `store.doubled = 5` are a compile-time error.

**Parameters:**

| Name | Type       | Description                                              |
| ---- | ---------- | -------------------------------------------------------- |
| `fn` | `Function` | Function that computes a value based on store properties |

**Returns:** A marker that defines a property on the store. The computed value is accessed directly as a property (e.g., `store.computedProperty`), not as a function call.

**👀 Important:** Computed properties are **read-only** by design. Attempting to assign a value directly to a computed property will throw an error. `setState` skips read-only `computed()` keys and, in development builds, warns when a partial update targets one. To update a computed value, you must modify the source properties that it depends on.

**Example:**

```js
import { store, computed } from "jods";

const prices = store({
  items: [10, 20, 30],
});

// Add a computed property
prices.total = computed(() =>
  prices.items.reduce((sum, price) => sum + price, 0)
);

console.log(prices.total); // 60

// Update the items
prices.items.push(40);
console.log(prices.total); // 100

// This would throw an error:
// prices.total = 200; // Error: Attempted to set non-settable computed property
```

### 🔍 `diff(oldState, newState)`

Generates a detailed diff object showing changes between two states.

**Parameters:**

| Name       | Type     | Description               |
| ---------- | -------- | ------------------------- |
| `oldState` | `Object` | Previous state to compare |
| `newState` | `Object` | Current state to compare  |

**Returns:** An object detailing the differences between states, or `undefined` when the inputs are deeply equal.

`diff()` walks cycles with ancestor tracking, so a circular property is reported as `{ __circular: true }` under any key name. Shared non-cyclic references (the same object under two sibling keys) are compared on each path.

**Example:**

```js
import { store, diff } from "jods";

const before = store({ name: "Pip", age: 30 });
const after = store({ name: "Pip", age: 31 });

const changes = diff(before, after);
console.log(changes);
// { age: { __old: 30, __new: 31 } }
```

### 🕰️ `history(store, options?)` (`jods/history`)

Creates a history tracker with time-travel capabilities for a store. Import from the separate `jods/history` entry. Recording is **active by default** (`active: true`); pass `{ active: false }` to opt out.

**Parameters:**

| Name                 | Type      | Description                                              |
| -------------------- | --------- | -------------------------------------------------------- |
| `store`              | `Object`  | A jods store created with `store()`                      |
| `options`            | `Object`  | Optional configuration options                           |
| `options.maxEntries` | `number`  | Maximum number of history entries to keep (default: 50)  |
| `options.active`     | `boolean` | Whether to record changes (default: `true`)              |
| `options.throttleMs` | `number`  | Coalesce rapid mutations into one entry per window (`<= 0`, omitted, or non-finite records immediately) |
| `options.debug`      | `boolean` | Extra history debug logs (default: `false`)              |

When `throttleMs > 0`, mutations inside the window share one trailing entry that diffs against the last recorded snapshot. `back()`, `forward()`, `travelTo()`, and `clear()` flush a pending window first. `destroy()` drops any pending timer so it cannot write later. Call `flush()` to end a step early, for example when a text field loses focus.

History records in-place nested property writes and array mutators (`push`, `splice`, `pop`, and similar) as their own entries. Use `batch()` to group several of those mutations into one history step.

**Returns:** An `IHistory<T>` controller:

- ⏮️ `back()`: Move back one step (no-op at the start)
- ⏭️ `forward()`: Move forward one step (no-op at the end)
- 🔢 `travelTo(index)`: Jump to a specific index
- 📜 `getEntries()` / `entries`: History entries (`{ state, timestamp, diff? }`). Both return the live array, not a snapshot
- 📍 `getCurrentIndex()` / `currentIndex`: Current index in the entry list
- ↩️ `canBack`: True when `back()` can move
- ↪️ `canForward`: True when `forward()` can move
- ✅ `flush()`: End the current step now, when `throttleMs` is waiting
- 🧹 `clear()`: Reset history to the current state
- 🗑️ `destroy()`: Unsubscribe and release

`canBack`, `canForward`, `currentIndex`, and `entries` are reactive. `JodsElement.render()`, `computed()`, and `onUpdate()` re-run when those values change. Same-store subscribers see the new `currentIndex`, `canBack`, and `entries` on the write that records them.

**Example:**

```js
import { store, json } from "jods";
import { history } from "jods/history";

const counter = store({ count: 0 });
const counterHistory = history(counter, { throttleMs: 50 });

counter.count = 1;
counter.count = 2;
counter.count = 3;
// After 50ms: initial snapshot + one entry with count 3

counterHistory.travelTo(0);
console.log(json(counter)); // { count: 0 }

counterHistory.forward();
console.log(json(counter)); // { count: 3 }
```

For more details on time-travel debugging, see the [Time-Travel Debugging](/time-travel-debugging) page.

### 🔋 `batch(store, fn)` (`jods/batch`)

Runs a function that makes multiple store updates, treating them as a single atomic update. Subscribers are notified only once after all changes are complete. Import from `jods/batch`.

**Parameters:**

| Name        | Type       | Description                                    |
| ----------- | ---------- | ---------------------------------------------- |
| `store`     | `Store`    | Store whose writes should coalesce             |
| `fn`        | `Function` | Function containing multiple store updates     |

**Returns:** The return value of the provided function

`batch()` and `beginBatch()` throw a `TypeError` (`batch expects a jods store root`) when the first argument is not a store root from `store()`.

**Example:**

```js
import { store } from "jods";
import { batch } from "jods/batch";

const user = store({
  firstName: "John",
  lastName: "Doe",
  isActive: false,
});

batch(user, () => {
  user.firstName = "Jane";
  user.lastName = "Smith";
  user.isActive = true;
});
```

For more details on batch operations, see the [Batch Updates](/batch) page.

### 🔋 `beginBatch(store)` and `commitBatch()` (`jods/batch`)

Manual control functions for starting and committing batch operations.

**Example:**

```js
import { store } from "jods";
import { beginBatch, commitBatch } from "jods/batch";

const cart = store({ items: [], total: 0 });

beginBatch(cart);

cart.items.push({ id: 1, name: "Widget", price: 10 });
cart.items.push({ id: 2, name: "Gadget", price: 20 });
cart.total = 30;

commitBatch();
```

### 🌍 `i18n(state)` (`jods/i18n`)

Opt-in localization helper. Bind a translator to an ordinary store (or plain object) that holds `locale`, optional `fallback`, and `messages` loaded from JSON per locale. Import from `jods/i18n`.

**Parameters:**

| Name    | Type        | Description                                      |
| ------- | ----------- | ------------------------------------------------ |
| `state` | `I18nState` | `{ locale, fallback?, messages }` store or object |

**Returns:** A callable `t(key, values?)` with `number`, `currency`, `date`, `relativeTime`, and `list` helpers backed by `Intl`.

**Example:**

```js
import { store } from "jods";
import { i18n } from "jods/i18n";
import en from "./locales/en.json";
import es from "./locales/es.json";

const i18nStore = store({
  locale: "en",
  fallback: "en",
  messages: { en, es },
});
const t = i18n(i18nStore);

t("hello", { name: "Ada" });
t("cart.items", { count: 3 });
t.currency(19.99, "USD");

i18nStore.locale = "es"; // reactive readers of t() update
```

For message JSON shape, plurals, and framework usage, see [Localization](/i18n).

### 💾 `persist(storage, store, options?)` (`jods/persist`)

Persists store snapshots and **auto-saves on proxy writes** after the initial load. Import from the separate `jods/persist` entry. Storage adapters live at `jods/persist/adapters` (`localStorage` / `sessionStorage` directly, plus `createIndexedDBStorage`, `createFallbackStorage`, `createAPIStorage`, …). Lean browser-only helpers live at `jods/persist/local`, `jods/persist/session`, and `jods/persist/indexeddb`. `computed()` properties are skipped on save and ignored on load, including computed values inside arrays. Rehydration skips `__proto__`, `constructor`, and `prototype` keys. General REST/CRUD stays with `fetch`.

**Parameters:**

| Name                     | Type                   | Description                                                                 |
| ------------------------ | ---------------------- | --------------------------------------------------------------------------- |
| `storage`                | `Storage`              | Storage mechanism (localStorage, sessionStorage, or custom)                 |
| `store`                  | `Object` or `Object[]` | A store or array of stores to persist                                       |
| `options`                | `Object`               | Optional configuration options                                              |
| `options.key`            | `string`               | Key to use in storage (default: `"jods"`)                                   |
| `options.version`        | `string` or `number`   | Schema version for migrations                                               |
| `options.migrate`        | `Function`             | Migration function `(oldState) => newState` (read prior version from `oldState.version`) |
| `options.partial`        | `Function`             | Select a subset to persist: `(state) => Partial<State>`                     |
| `options.allowList`      | `string[]`             | If provided, only these keys are persisted                                  |
| `options.denyList`       | `string[]`             | Keys to exclude from persistence                                            |
| `options.sensitiveKeys`  | `string[]`             | Keys that should never be persisted (supports dot notation)                 |
| `options.debounceMs`     | `number`               | Debounce interval for writes in ms (default: `100`)                         |
| `options.throttleMs`     | `number`               | Alternative throttle interval for writes in ms                              |
| `options.loadOnlyMode`   | `boolean`              | Only load from storage, don't save changes                                  |
| `options.onError`        | `Function`             | Error handler for storage/parsing errors                                    |

**Returns:** Cleanup function to stop persistence

**Example:**

```js
import { store } from "jods";
import { persist } from "jods/persist";

// Create a store
const settings = store({
  theme: "light",
  fontSize: 16,
  notifications: true,
});

// Basic persistence with localStorage
const cleanup = persist(localStorage, settings, {
  key: "app-settings",
});

// Later, stop persistence
cleanup();
```

### 💾 `persist(store, keyOrOptions?)` (`jods/persist/local`, `jods/persist/session`)

Lean Web Storage helpers for apps that only need `localStorage` or `sessionStorage`. Import from `jods/persist/local` or `jods/persist/session`. The store comes first. Pass a string key or an options object. Missing or blocked storage (including SSR) returns a no-op unsubscribe. Snapshots use `JSON.stringify(store)`, which drops `computed()` functions. Load merges nested objects and array items so live `computed()` properties stay in place, skips `__proto__`, `constructor`, and `prototype` at every level, and ignores corrupt JSON, `null`, primitives, and arrays. `version` is treated as persistence metadata only when `options.version` is set; otherwise a store `version` key is saved and restored like any other property.

**Parameters:**

| Name | Type | Description |
| --- | --- | --- |
| `store` | `Object` | Store to persist |
| `key` | `string` | Optional positional storage key (default: `"jods"`) |
| `options.key` | `string` | Storage key when the second argument is an options object |
| `options.debounceMs` | `number` | Debounce interval for writes in ms (default: `100`; `0` saves immediately) |
| `options.include` | `string[]` | Top-level keys to persist |
| `options.exclude` | `string[]` | Top-level keys to skip |
| `options.version` | `string` or `number` | Schema version stored with the snapshot |
| `options.migrate` | `Function` | `(stored) => next` when the stored version differs |
| `options.validate` | `Function` | `jods/persist/local` only: `(stored) => boolean` or `{ valid }`. `false` or an error loads nothing |

**Returns:** Cleanup function that unsubscribes, clears any pending timer, and flushes a pending save once.

```js
import { store } from "jods";
import { persist } from "jods/persist/local";

const settings = store({ theme: "light", fontSize: 16 });
const cleanup = persist(settings, "app-settings");
cleanup();
```

Use full `jods/persist` for custom adapters, multi-store keys, validation, and nested filters.

### 💾 `persist(store, keyOrOptions?)` (`jods/persist/indexeddb`)

Lean IndexedDB helper with the same store-first options as `jods/persist/local`. Import from `jods/persist/indexeddb`. `persist()` returns a `Promise` that resolves after the initial load. `await persist(...)` before mutating so the load finishes first. Missing or `SecurityError`-blocked `indexedDB` (including SSR) resolves to a no-op unsubscribe. Defaults: `key` `"jods"`, `dbName` `"jods"`, `storeName` `"persist"`. The helper opens the named database at its current version, creates the object store on first use, and bumps the database version when an existing database is missing that store. Open connections close on `versionchange` and reopen on the next save. An external open connection that ignores `versionchange` blocks the upgrade until that connection closes. Snapshots use `JSON.stringify(store)`. Load merges nested objects and array items so live `computed()` properties stay in place, skips `__proto__`, `constructor`, and `prototype` at every level, and ignores corrupt JSON, `null`, primitives, and arrays.

**Parameters:**

| Name | Type | Description |
| --- | --- | --- |
| `store` | `Object` | Store to persist |
| `key` | `string` | Optional positional storage key (default: `"jods"`) |
| `options.key` | `string` | Storage key when the second argument is an options object |
| `options.dbName` | `string` | IndexedDB database name (default: `"jods"`) |
| `options.storeName` | `string` | Object store name (default: `"persist"`) |
| `options.debounceMs` | `number` | Debounce interval for writes in ms (default: `100`; `0` saves immediately) |
| `options.include` | `string[]` | Top-level keys to persist |
| `options.exclude` | `string[]` | Top-level keys to skip |
| `options.version` | `string` or `number` | Schema version stored with the snapshot |
| `options.migrate` | `Function` | `(stored) => next` when the stored version differs |

**Returns:** `Promise<() => void>`. The cleanup function unsubscribes, clears any pending timer, flushes a pending save once, and closes the database.

```js
import { store } from "jods";
import { persist } from "jods/persist/indexeddb";

const settings = store({ theme: "light", fontSize: 16 });
const cleanup = await persist(settings, "app-settings");
cleanup();
```

#### Advanced Usage

**Selective Persistence:**

```js
// Only persist specific properties
persist(localStorage, settings, {
  key: "app-settings",
  allowList: ["theme", "fontSize"],
});

// Exclude sensitive properties
persist(localStorage, settings, {
  key: "app-settings",
  denyList: ["tempData"],
  sensitiveKeys: ["authToken", "personalData"],
});

// Shape the persisted payload with a function
persist(localStorage, settings, {
  key: "app-settings",
  partial: (state) => ({
    theme: state.theme,
    fontSize: state.fontSize,
  }),
});
```

**Multiple Stores:**

```js
const userStore = store({ name: "User", preferences: {} });
const appStore = store({ theme: "dark" });

// Persist multiple stores under one key
persist(localStorage, [userStore, appStore], {
  key: "app-state",
});
```

**Versioning and Migrations:**

```js
persist(localStorage, settings, {
  key: "app-settings",
  version: 2, // Current schema version
  migrate: (oldState) => {
    // Read the previous version from oldState.version
    if (oldState.version === 1) {
      return {
        ...oldState,
        // Transform state for version 2
        theme: oldState.theme || "system",
        fontSize: oldState.textSize || 16, // renamed property
      };
    }
    return oldState;
  },
});
```

**Async Storage:**

```js
const asyncStorage = {
  getItem: async (key) => {
    const value = await fetchFromAPI(key);
    return value;
  },
  setItem: async (key, value) => {
    await saveToAPI(key, value);
  },
  removeItem: async (key) => {
    await deleteFromAPI(key);
  },
};

// Persistence with async storage
persist(asyncStorage, settings, {
  key: "remote-settings",
});
```

#### Helper Functions

**`getPersisted(storage, key?)`**

Gets persisted data without affecting any store. `key` defaults to `"jods"`.

```js
import { getPersisted } from "jods/persist";

// Get persisted data
const savedSettings = getPersisted(localStorage, "app-settings");
console.log(savedSettings); // { theme: "dark", fontSize: 16 }
```

**`clearPersisted(storage, key)`**

Clears persisted data for a specific key.

```js
import { clearPersisted } from "jods/persist";

// Clear persisted data
clearPersisted(localStorage, "app-settings");
```

**`isPersisted(store)`**

Checks if a store is currently being persisted.

```js
import { isPersisted } from "jods/persist";

// Check if the store is persisted
if (isPersisted(settings)) {
  console.log("Settings are being persisted");
}
```

**`isPersistAvailable()`**

Checks if persistence is available in the current environment.

```js
import { isPersistAvailable } from "jods/persist";

// Check if persistence is available
if (isPersistAvailable()) {
  // Safe to use persistence
}
```

For more details on persistence options and patterns, see the [State Persistence](/state-persistence) page.

### 📡 `stream(source, store, options?)` (`jods/stream`)

One-way event streaming into a store by mutating the proxy directly. **Not WebSocket-only** - also `EventSource`, `BroadcastChannel`, `ReadableStream` / NDJSON (`fromLineStream`), `AsyncIterable`, and callback sources. Import from the separate `jods/stream` entry.

```js
import { store } from "jods";
import { stream, fromLineStream } from "jods/stream";

const chat = store({ messages: [] });
const stop = stream(new WebSocket("wss://chat.example.com"), chat, {
  into: "messages",
  transform: (m) => JSON.parse(m.data),
});

// HTTP NDJSON example
const events = store({ events: [] });
const res = await fetch("/api/events");
if (res.body) {
  stream(fromLineStream(res.body), events, { into: "events" });
}
```

Use `into: "messages"` (push/assign), `into: (event, store) => { ... }`, a 3rd-arg apply handler, or omit `into` to shallow-merge. See the [Streaming](/streaming) page for sources, options, and helpers.

### 🧱 `JodsElement` (`jods/element`)

Optional Web Components base class. Calls `build(root)` once on first connect, auto-tracks jods store reads in `render()`, unsubscribes on disconnect, and coalesces re-renders into one microtask. Explicit `store` / `stores` remain supported. Optional `static shadow`, `static props`, and opt-in `static hydrate`. Import from the separate `jods/element` entry.

```js
// counter-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  // static shadow = true; // optional open shadow root
  // static hydrate = true; // keep static / SSR DOM until the first update
  build(root) {
    const btn = document.createElement("button");
    btn.textContent = "+";
    btn.onclick = () => counter.count++;
    this.b = document.createElement("b");
    root.append(btn, this.b);
  }
  render() {
    this.b.textContent = counter.count;
  }
}
XCounter.define("x-counter");
```

Prefer `XCounter.define("x-counter")` after the class body (zero ordering footgun). `define("x-counter", XCounter)` also works. Inside the class body, place `static { this.define("x-counter"); }` **below** `static props` and `static shadow`. Development (`process.env.NODE_ENV !== "production"`) warns if that order is reversed. The static forms return the subclass constructor.

| Member | Role |
| --- | --- |
| `store` / `stores` | Optional explicit subscriptions. `render()` already auto-tracks jods store reads. |
| `static shadow` | `true` → `{ mode: "open" }`, or a `ShadowRootInit`. Reuses an existing open Declarative Shadow DOM `shadowRoot`. |
| `static hydrate` | Opt-in (`true`). On first connect, keep existing Light DOM or open DSD until the first update when the root already has a child and connect is clean. Default `false`. Until then, events in the template do nothing. [When to use it](./guides/web-components-reference#static-hydrate). |
| `static props` | Plain object of default values. Primitives become instance fields and kebab-case observed attributes. Objects stay JS-only. |
| `observedAttributes` | Derived from primitive `static props` keys unless the subclass overrides it |
| `root` | Shadow root when shadowed, otherwise the host. TypeScript types this as `ShadowRoot \| this`. |
| `build(root)` | One-time DOM setup (never on reconnect). TypeScript types `root` as `ShadowRoot \| HTMLElement`. Existing overrides may still use `ParentNode`, `HTMLElement`, or `ShadowRoot`. |
| `render()` | Patch from the **live** store, return `html\`...\`` / another `Symbol.for("jods.render")` value, or return a `Node` / `Node[]` to mount with `replaceChildren`. `undefined` keeps an imperative paint. `null` / `false` clear `this.root` (try/catch + spin cap of 8) |
| `update()` | Schedule a coalesced re-render; call from property setters |
| `attributeChangedCallback` | Syncs `static props` from attributes, then calls `update()` |
| `signal` | Connect-scoped `AbortSignal`. Created lazily on the first read while connected, aborted on disconnect, and replaced with a fresh signal on reconnect. Read it in `onconnect()` or an event handler. A read before connect, inside `build()`, or after disconnect returns an already-aborted signal and warns in development. A `static props` key named `signal` replaces it, but TypeScript no longer lets a subclass declare a member with that name. |
| `onconnect` / `ondisconnect` | Outside resources (window listeners, timers). Listener-only `onconnect()` keeps a hydrate skip; store, prop, or attribute writes inside it commit. Prefer `this.signal` for listeners and `fetch()` so they abort on disconnect. |
| `static define(tag)` | Prefer after the class body. Registers the subclass tag and returns the constructor. No-ops if the tag is already registered or `customElements` is missing (HMR / SSR safe). For `static { this.define(tag); }`, place it below `static props` and `static shadow`; development warns if reversed. |
| `define(name, Class)` | `customElements.define` that no-ops if already registered |

Development also warns when an open `shadowRoot` exists without `static shadow = true` (Light DOM `render()` while Declarative Shadow DOM hides it). Production strips that warning. Full hydrate behavior: [Static-first hydrate](/guides/web-components-reference#static-hydrate).

`static props` example:

```js
// badge-card.ts
class XBadge extends JodsElement {
  static props = { count: 0, items: [], onSelect: () => {}, label: "" };
}
```

Boolean attributes use HTML presence. A default of `true` still becomes `false` when the attribute is missing. Props do not reflect to attributes by default. Array and object defaults are shared by reference. Prefer `this.items = [...this.items, x]` over `this.items.push(x)`. For mutable collections, use `store()` and read it in `render()` so auto-tracking repaints:

```js
state = store({ items: [] });
```

In development, plain-object and array defaults are deep-frozen with a warning. The `development` export loads that build.

See [Using jods with Web Components](/guides/web-components).

### 🧷 `h` (`jods/h`)

Tiny hyperscript helper. Import from `jods/h`. HTML elements only.

```js
import { h } from "jods/h";

const btn = h("button", { onclick: () => counter.count++, type: "button" }, "+");
const sel = h(
  "select",
  { ".value": "b" },
  h("option", { value: "a" }, "A"),
  h("option", { value: "b" }, "B")
);
```

`h(tag, props?, ...children)`: pass `null` for props when you only have children. Known HTML tags infer their element type (`h("button")` is `HTMLButtonElement`). Custom elements declared on `HTMLElementTagNameMap` infer that class. Other string tags return `HTMLElement`. `on*` + function → listener (lowercase names: `onclick`, not `onClick`); `.prop` is applied after children; other keys are attributes, including string-only `style`. Skips `null` / `undefined` / `false` / `true` children. Do not pass untrusted strings to `onclick` or `.innerHTML`. `JodsElement.render()` may return the created `Node` (or a `Node[]`); the element mounts it into `this.root`.

### 📄 `html` / `render` (`jods/html`)

Tagged-template markup with in-place updates. Import from `jods/html`. `JodsElement.render()` may return an `html\`...\`` result. The element mounts it into `this.root`.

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

### `reconcileList` (`jods/list`)

Optional keyed-list helper. Import from `jods/list`.

```js
import { reconcileList } from "jods/list";

reconcileList(
  ul,
  todos.items,
  (item) => item.id,
  (item, _index, node) => {
    const li = node ?? document.createElement("li");
    if (li.textContent !== item.text) li.textContent = item.text;
    return li;
  }
);
```

`parent` should contain only list rows. `render` receives the previous node for that key and must return an `Element` or `Text` node to keep. Do not return a `DocumentFragment` (it empties on the next pass) or an `HtmlResult` (that throws a `TypeError`). Reorder, insert, and delete reuse nodes (`===`) so focus and input state stay put. Missing or duplicate keys skip that item. See the [Web Components guide](/guides/web-components#lists-and-inputs) for a complete TodoList.

### 🔄 `sync` (`jods/sync`)

Cross-tab and multi-client store sync lives on the separate `jods/sync` entry. See the [Sync API reference](/sync/api-reference).

### 🧪 Zod helpers (`jods/zod`)

`j` / `jod` schema helpers for stores. Peer: `zod`. See [Zod Integration](/zod-integration).

### 🧭 React Router (`jods/react-router`)

`defineStore` and `useJods` for React Router loader/action flows. See [React Router](/react-router) and the [React Router API reference](/react-router/api-reference).

## 🔎 Hints in development {#development-hints}

From 4.6 on, `jods` and `jods/element` tell you in the console when a call would do nothing and say nothing. Each hint names the right call and appears once.

| Call | Hint |
| --- | --- |
| `store([1, 2])`, `store(() => ({ ... }))`, `store("x")` | Give it an object with keys: `store({ items: [...] })` |
| `s.tags.add(x)` on a `Map`, `Set` or `Date` in a store that something shows | Use a plain object or array, or assign a copy |
| `s.total = 3` on a `computed()` | The error says to change what it reads |
| `json(s)` or `json({ total })` in `render()`, and the element misses a change | Read `s.count` or `total()` |
| `onUpdate(s.items, ...)` | Pass the store itself |
| `render()` that returns a list of templates or HTML as text, or is `async` | What to return instead |
| `${total}` in a template, which shows the function's code | `${total()}` |
| A button in a form without `@submit` that loads the page again | `type="button"`, or `@submit` |

Published builds have none of this. Vite (`vite dev`) and webpack (`mode: "development"`) load the hints by themselves. In Node, run `node -C development app.js`. Without a bundler, import `dist/index.dev.js` and `dist/element.dev.js`.

## 🔌 Framework Integration

### ⚛️ React

**`useJods(store)`**

React hook for subscribing to a jods store. Nested writes keep the same array or object identity, so a `React.memo` child that compares `state.items` by reference can skip an update after an in-place mutation such as `push`.

**Parameters:**

| Name    | Type     | Description                         |
| ------- | -------- | ----------------------------------- |
| `store` | `Object` | A jods store created with `store()` |

**Returns:** The current state of the store, updated reactively

**Example:**

```jsx
import { useJods } from "jods/react";
import { store } from "jods";

// Create a store
const counter = store({ count: 0 });

function Counter() {
  // Hook into the store
  const state = useJods(counter);

  return (
    <div>
      <p>Count: {state.count}</p>
      <button onClick={() => counter.count++}>Increment</button>
    </div>
  );
}
```

**`usePersist(storage, store, options?)`**

React hook for persisting a store to storage.

**Parameters:**

| Name      | Type                   | Description                                                 |
| --------- | ---------------------- | ----------------------------------------------------------- |
| `storage` | `Storage`              | Storage mechanism (localStorage, sessionStorage, or custom) |
| `store`   | `Object` or `Object[]` | A store or array of stores to persist                       |
| `options` | `Object`               | Same options as `persist()` function                        |

**Example:**

```jsx
import { useJods, usePersist } from "jods/react";
import { store } from "jods";

// Create a store
const settings = store({
  theme: "light",
  fontSize: 16,
});

function SettingsComponent() {
  // Use the store
  const state = useJods(settings);

  // Persist with localStorage
  usePersist(localStorage, settings, {
    key: "user-settings",
  });

  return (
    <div>
      <select
        value={state.theme}
        onChange={(e) => (settings.theme = e.target.value)}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  );
}
```

### ⚡️ Preact

jods develops and tests against Preact 11. The optional peer range remains `preact >= 10`.

**`useJods(store)`**

Preact hook for subscribing to a jods store.

**Parameters:**

| Name    | Type     | Description                         |
| ------- | -------- | ----------------------------------- |
| `store` | `Object` | A jods store created with `store()` |

**Returns:** The current state of the store, updated reactively

**Example:**

```jsx
import { useJods } from "jods/preact";
import { store } from "jods";

// Create a store
const counter = store({ count: 0 });

function Counter() {
  // Hook into the store
  const state = useJods(counter);

  return (
    <div>
      <p>Count: {state.count}</p>
      <button onClick={() => counter.count++}>Increment</button>
    </div>
  );
}
```

**`usePersist(storage, store, options?)`**

Preact hook for persisting a store to storage.

**Parameters:**

| Name      | Type                   | Description                                                 |
| --------- | ---------------------- | ----------------------------------------------------------- |
| `storage` | `Storage`              | Storage mechanism (localStorage, sessionStorage, or custom) |
| `store`   | `Object` or `Object[]` | A store or array of stores to persist                       |
| `options` | `Object`               | Same options as `persist()` function                        |

**Example:**

```jsx
import { useJods, usePersist } from "jods/preact";
import { store } from "jods";

// Create a store
const settings = store({
  theme: "light",
  fontSize: 16,
});

function SettingsComponent() {
  // Use the store
  const state = useJods(settings);

  // Persist with localStorage
  usePersist(localStorage, settings, {
    key: "user-settings",
  });

  return (
    <div>
      <select
        value={state.theme}
        onChange={(e) => (settings.theme = e.target.value)}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  );
}
```

### 💿 Remix

jods provides first-class integration with Remix 💿, replacing traditional loaders and actions with reactive stores.

**`defineStore(options)`**

Creates a reactive store with server-side handlers and loaders.

**Parameters:**

| Name               | Type        | Description                                                     |
| ------------------ | ----------- | --------------------------------------------------------------- |
| `options`          | `Object`    | Configuration options for the store                             |
| `options.name`     | `string`    | Unique name for the store (required)                            |
| `options.schema`   | `ZodSchema` | Zod schema for type validation                                  |
| `options.defaults` | `Object`    | Default values for store properties                             |
| `options.handlers` | `Object`    | Form handler functions that process form submissions            |
| `options.loader`   | `Function`  | Async function that loads server data, similar to Remix loaders |

**Example:**

```jsx
// Define a store with server-side handlers
import { defineStore } from "jods/remix";
import { z } from "zod";

export const user = defineStore({
  name: "user",
  schema: z.object({
    name: z.string(),
    email: z.string().email(),
  }),
  loader: async () => {
    // Load user data from database
    return { name: "Pip Hazel", email: "pip.hazel@acorn.cache" };
  },
  handlers: {
    async updateProfile({ current, form }) {
      // Process form submission
      return {
        ...current,
        name: form.get("name"),
        email: form.get("email"),
      };
    },
  },
});

// In your component
import { useJodsStore, useJodsForm } from "jods/remix";

function ProfileComponent() {
  const userData = useJodsStore(user);
  const { Form } = useJodsForm(user, "updateProfile");

  return (
    <Form>
      <input name="name" defaultValue={userData.name} />
      <button type="submit">Update</button>
    </Form>
  );
}
```

**`createCookieStorage(options)`**

Creates a persistence storage adapter using Remix cookies for server-side persistence.

**Parameters:**

| Name             | Type     | Description                                |
| ---------------- | -------- | ------------------------------------------ |
| `options`        | `Object` | Cookie configuration options               |
| `options.cookie` | `Object` | Remix cookie options (name, secrets, etc.) |

**Example:**

```jsx
import { createCookieStorage } from "jods/remix";
import { json, redirect } from "@remix-run/node";
import { Form, useLoaderData } from "@remix-run/react";
import { store } from "jods";
import { useEffect } from "react";
import { useJods, usePersist } from "jods/react";

// Create a cookie-based storage adapter
const cookieStorage = createCookieStorage({
  cookie: {
    name: "app_settings",
    secrets: ["your-secret-key"],
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 1 week
  },
});

// Default settings. All requests share this store, so never write a user's data to it
const settingsStore = store({
  theme: "light",
  fontSize: "medium",
});

// Server-side loader (runs on each request)
export async function loader({ request }) {
  // Load persisted data from cookie
  const persistedData = await cookieStorage.getItem("user-settings");

  // Create a fresh copy for this request
  const settings = { ...settingsStore };

  if (persistedData) {
    try {
      const parsedData = JSON.parse(persistedData);
      // Update the settings with cookie data
      Object.assign(settings, parsedData);
    } catch (e) {
      console.error("Failed to parse persisted data", e);
    }
  }

  // Return settings to the client for hydration
  return json({ settings });
}

// Server-side action (runs on form submissions)
export async function action({ request }) {
  const formData = await request.formData();
  const theme = formData.get("theme");
  const fontSize = formData.get("fontSize");

  // Create response
  const response = redirect("/settings");
  const headers = new Headers(response.headers);

  // Save to cookie with proper headers
  await cookieStorage.setItem(
    "user-settings",
    JSON.stringify({
      theme,
      fontSize,
    }),
    { headers }
  );

  // Return response with cookie headers
  return new Response(null, {
    status: response.status,
    headers,
  });
}

// Client-side component
export default function SettingsPage() {
  const { settings } = useLoaderData();

  // Create client-side store
  const clientStore = store({
    theme: "light",
    fontSize: "medium",
  });

  // First hydrate from server data
  useEffect(() => {
    Object.assign(clientStore, settings);
  }, [settings]);

  // Then set up client-side persistence (browser storage)
  usePersist(typeof window !== "undefined" ? localStorage : null, clientStore, {
    key: "user-settings",
  });

  // Use the store in UI
  const state = useJods(clientStore);

  return (
    <div>
      <h1>Settings</h1>
      <Form method="post">
        <label>
          Theme:
          <select name="theme" defaultValue={state.theme}>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>

        <label>
          Font Size:
          <select name="fontSize" defaultValue={state.fontSize}>
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </label>

        <button type="submit">Save</button>
      </Form>
    </div>
  );
}
```

This example demonstrates:

1. Creating a cookie storage adapter for server-side persistence
2. Loading settings from cookies in the loader
3. Saving settings to cookies in the action with proper header handling
4. Hydrating the client store with server data
5. Setting up client-side persistence with `usePersist`
6. Using the store in a React component with `useJods`

For comprehensive documentation on Remix integration, see the [Remix Integration Guide](/remix) 💿.

### Store

Creates a reactive store that can be directly mutated.

```js
import { store } from "jods";

const user = store({
  firstName: "Pip",
  lastName: "Hazel",
});

// Direct property access & mutation
console.log(user.firstName); // "Pip"
user.firstName = "Dewey";
```

#### Implementation Details

The store uses a signal-based implementation for fine-grained reactivity:

- Each property in the store is backed by a signal (read/write pair)
- Subscribers only re-run when properties they actually access change
- Property dependencies are tracked automatically when subscribers run
- Updates only notify the subscribers that depend on the changed properties
- Adding new properties dynamically is fully supported

#### Subscription Behavior

```js
// Subscribe to changes in the store
const unsubscribe = store.subscribe(() => {
  // This function runs immediately when subscribed, and again on
  // each notification, to track which properties you currently access
  console.log("Current count:", store.count);

  // Then it will run again only when those currently tracked properties change
});

// Later, stop receiving updates
unsubscribe();
```

The `subscribe` function automatically:

1. Tracks which properties are accessed during the subscriber function
2. Only notifies your subscriber when those specific properties change
3. Re-tracks dependencies each time your function runs (for dynamic dependencies)
4. Treats subscribers that don't access any properties as global subscribers (notified on any change, including in-place nested writes)
5. Treats a subscriber as a snapshot reader when its parameter list has a named parameter, including a destructured parameter, a rest parameter, or a default value. Snapshot readers receive a plain structuredClone-safe state object, including after nested writes such as `push` and index assignment. Text in the function body does not count as snapshot intent.

Every subscriber runs for every write, and the first error is thrown after that, to the code that made the change.

When calling `unsubscribe()`:

1. The subscriber is immediately removed from all internal tracking maps
2. All signal-level subscriptions are properly cleaned up
3. The subscriber will never be called again for any state changes
4. All references are removed, preventing memory leaks

For more details on the reactivity system, see the [Fine-grained Reactivity](/fine-grained-reactivity) page.

#### API

```ts
function store<T extends Record<string, any>>(
  initialState: T
): StoreData<T> & Store<StoreData<T>>;

interface Store<T> {
  getState(): T;
  setState(partial: Partial<T>): {
    changedKeys: Set<string>;
    prevState: T;
    currentState: T;
  } | null;
  subscribe(
    subscriber: (state: T, prevState: T) => void,
    options?: { skipInitialCall?: boolean }
  ): () => void;
}
```

`StoreData<T>` unwraps `computed()` keys to their return types (required computed keys are readonly) and is exported from `jods`.

#### Methods

| Method                         | Description                                                                 |
| ------------------------------ | --------------------------------------------------------------------------- |
| `getState()`                   | Returns the current state object. Nested writes keep the same array or object identity on the store, `getState()`, and `computed()` reads of that key. |
| `setState(partial)`            | Applies a partial update. Own keys only. Read-only `computed()` keys are skipped; development builds warn when `setState` targets one of those keys. |
| `subscribe(fn, options?)`      | Subscribes to state changes with automatic dependency tracking              |
