<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/static/img/favicon/dark/favicon-dark-512.png">
    <source media="(prefers-color-scheme: light)" srcset="docs/static/img/favicon/light/favicon-light-512.png">
    <img alt="jods logo" src="docs/static/img/favicon/light/favicon-light-512.png" width="96">
  </picture>

# 🐿️ 🦆 jods - JSON Dynamics System

<p align="center"><code>state.framework.is = "awesome"</code></p>

> Set it and forget it!

[![CI](https://github.com/clamstew/jods/actions/workflows/ci.yml/badge.svg)](https://github.com/clamstew/jods/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/jods.svg?style=flat-square&color=7dd3e8)](https://www.npmjs.com/package/jods)
[![minzipped size](https://img.shields.io/bundlejs/size/jods?exports=store&style=flat-square&color=f5c842)](https://bundlejs.com/?q=jods&treeshake=%5B%7B+store+%7D%5D)
[![npm downloads](https://img.shields.io/npm/dm/jods.svg?style=flat-square&color=7dd3e8)](https://www.npmjs.com/package/jods)
[![TypeScript](https://img.shields.io/badge/TypeScript-4.9%2B-2c241b?style=flat-square)](https://www.typescriptlang.org/)
[![Docs](https://img.shields.io/badge/docs-jods.run-f5c842?style=flat-square)](https://jods.run)
[![MIT License](https://img.shields.io/badge/license-MIT-2c241b?style=flat-square)](./LICENSE)

[Docs](https://jods.run) · [Web Components](https://jods.run/guides/web-components) · [API Reference](https://jods.run/api-reference) · [Examples](https://jods.run/intro)

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/readme-hero-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="assets/readme-hero-light.png">
    <img alt="jods - store() → mutate → json()" src="assets/readme-hero-light.png" width="100%">
  </picture>
</div>

A fun, intuitive reactive state library that makes JavaScript objects come alive. Build lightweight stores that respond to changes, compute derived values, and keep your application state in sync. All with a simple, playful API that feels natural to use.

## ✨ Features

| | |
| --- | --- |
| ☁️ **Zero dependencies** | Tiny core; ES module + CJS |
| 🔄 **Reactive `store()`** | Direct mutation + `onUpdate` / `subscribe` |
| 🧮 **`computed()`** | Built-in derived values |
| 📸 **`json()` snapshots** | Cached, structural sharing |
| 🔍 **`diff()`** | Change detection baked in |
| 🔋 **Batched updates** | `batch(store, fn)` from `jods/batch` (and manual begin/commit) |
| 🧱 **Web Components** | `jods/element` + optional `jods/h` / `jods/html` / `jods/list` |
| ⚛️ **React / Preact** | `useJods` via `useSyncExternalStore` |
| 💿 **Remix / React Router** | Loaders, forms, hydration, optimistic updates |
| 💾 **Persist** | `jods/persist`, lean `jods/persist/local` / `jods/persist/session`, storage adapters |
| 🕰️ **History** | Time-travel debugging (`jods/history`) |
| 🌐 **Sync / Stream** | Bidirectional sync + one-way event streaming |
| 🧩 **Zod-friendly** | `j` / `jod` aliases (`jods/zod`) |
| 🛡️ **TypeScript** | Full type definitions |

## 📦 Installation

```bash
npm install jods
```

## 🚀 Usage

```ts
import { store, json, onUpdate, computed } from "jods";

const user = store({
  firstName: "Burt",
  lastName: "Macklin",
  mood: "curious",
});

// Subscribe to changes - callbacks trigger for EACH property change
onUpdate(user, (newUserState) => {
  console.log("User state updated:", json(newUserState));
  // Updates fire granularly, once per property change:
  // 1st update: { firstName: "Burt Macklin", lastName: "Macklin", mood: "curious" }
  // 2nd update: { firstName: "Burt Macklin", lastName: "Macklin", mood: "sneaky" }
  // 3rd update: { firstName: "Burt Macklin", lastName: "Macklin", mood: "sneaky", fullName: "Burt Macklin Macklin" }
});

// Mutate existing fields - each change triggers the onUpdate callback
user.firstName = "Burt Macklin";
user.mood = "sneaky";

// Add new computed field - also triggers onUpdate
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

console.log(json(user)); // { firstName: "Burt Macklin", lastName: "Macklin", mood: "sneaky", fullName: "Burt Macklin Macklin" }
```

### Reactive Dataflow

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/readme-dataflow-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/readme-dataflow-light.svg">
    <img alt="jods reactive dataflow: plain writes notify synchronously; batch(store, fn) coalesces into one notify" src="assets/readme-dataflow-light.svg" width="100%">
  </picture>
</div>

### 🧱 Web Components

Three paths in recommended order. Measured gzip sizes from `main` ([bundle size guide](https://jods.run/bundle-size)). Keep `JodsElement` classes in their own files.

#### 1. `jods/html` - recommended / Lit-style tagged templates (**2.93 kB** gzip standalone, **4.64 kB** with `jods/element`, **0 B** when unused)

```js
// counter-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  render() {
    return html`
      <button @click=${() => counter.count--}>-</button>
      <b>${counter.count}</b>
      <button @click=${() => counter.count++}>+</button>
    `;
  }
}
XCounter.define("x-counter");
```

#### 2. `jods/h` - smaller drop-in swap (**401 B** gzip standalone, **2.11 kB** with `jods/element`)

```js
// counter-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  build(root) {
    this.b = h("b");
    root.append(
      h("button", { onclick: () => counter.count-- }, "-"),
      this.b,
      h("button", { onclick: () => counter.count++ }, "+")
    );
  }
  render() {
    this.b.textContent = String(counter.count);
  }
}
XCounter.define("x-counter");
```

#### 3. Plain `jods/element` - no helper package, raw DOM (**1.71 kB** gzip)

```js
// counter-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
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

`JodsElement.render()` auto-tracks jods store reads, so the element repaints when those stores change. Explicit `store` / `stores` remain supported for custom stores and for stores that should repaint even when a given render does not read them.

Prefer `XCounter.define("x-counter")` after the class body (zero ordering footgun). `define("x-counter", XCounter)` also works. Inside the class, place `static { this.define("x-counter"); }` **below** `static props` and `static shadow`. Development (`process.env.NODE_ENV !== "production"`) warns if that order is reversed; production stays **0 B**. The static forms return the subclass constructor.

Unused markup helpers stay at **0 B**. Do not pass untrusted strings to `onclick` or `.innerHTML`.

Keyed lists (TodoList, feeds) use optional `jods/list`. `reconcileList(parent, items, keyOf, render)` reuses row nodes across reorder, insert, and delete. See the [Web Components guide](https://jods.run/guides/web-components#lists-and-inputs).

#### Reactive `static props` (new in jods@2.3.0)

Declare parent-to-child fields with a plain object of defaults. Primitive keys become reactive instance properties and kebab-case observed attributes. Object, `null`, `undefined`, and function keys stay JS-only. Props do not reflect back to attributes by default.

```js
// badge-card.ts
import { JodsElement } from "jods/element";

class XBadge extends JodsElement {
  static props = { count: 0, items: [], onSelect: () => {} };

  render() {
    this.root.textContent = `${this.count}: ${this.items.join(",")}`;
  }
}
XBadge.define("x-badge");
```

Replace arrays and objects. In-place mutation does not call `update()`:

```js
// Avoid: mutates the shared default and skips update()
this.items.push(x);

// Prefer: immutable replace triggers update()
this.items = [...this.items, x];
```

For mutable collections or per-instance reactive state, prefer `store()`:

```js
state = store({ items: [] });
// render() reads this.state.items, so auto-tracking repaints on change
```

See [Using jods with Web Components](https://jods.run/guides/web-components) and `examples/web-components-*.ts`.

### ⚛️ React/Preact Integration

JODS includes built-in React/Preact support via dedicated entry points.

This package develops and tests against React 19 and Preact 11. Optional peer ranges remain `react >=16.8` and `preact >=10`.

```jsx
// For React
import { useJods } from "jods/react";

// For Preact
import { useJods } from "jods/preact";

// Create a store
const user = store({
  firstName: "Burt",
  lastName: "Macklin",
  mood: "curious",
});

// Add a computed property
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

// Component usage (works with both React and Preact)
function Profile() {
  // Use the hook with your store
  const state = useJods(user);

  return (
    <div>
      <p>
        Name: {state.firstName} {state.lastName}
      </p>
      <p>Mood: {state.mood}</p>
      {state.fullName && <p>Full name: {state.fullName}</p>}

      <button onClick={() => (state.firstName = "Burt Macklin")}>
        Go Undercover
      </button>

      <button onClick={() => (state.mood = "sneaky")}>Change Mood</button>
    </div>
  );
}
```

The React hook works with React 16.8+ and uses `useSyncExternalStore` for React 18+ with a compatibility layer for older versions. The Preact hook uses Preact's native hooks API for optimal performance.

### 🧪 TypeScript Support

jods is built with TypeScript and provides full type definitions for all its APIs:

```ts
import { store, computed } from "jods";
import type { ComputedValue } from "jods";

// Define state interface (optional but recommended)
interface UserState {
  firstName: string;
  lastName: string;
  age: number;
  fullName?: ComputedValue<string>; // Will be added later
}

// Create typed store
const user = store<UserState>({
  firstName: "Burt",
  lastName: "Macklin",
  age: 30,
});

// TypeScript will enforce the correct shape
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

// Type error! Property 'invalid' does not exist
// user.invalid = "value";
```

### 🔄 Change Tracking

Track changes between store states - great for logging or syncing:

```js
// Track changes using diff
import { store, onUpdate, diff } from "jods";

const user = store({
  firstName: "Burt",
  lastName: "Macklin",
  mood: "curious",
});

// Subscribe with diff tracking
onUpdate(user, (newUserState, oldUserState) => {
  console.log("Change detected:", diff(oldUserState, newUserState));
  // Example output: { firstName: ["Burt", "Burt Macklin"], mood: ["curious", "sneaky"] }
});

user.firstName = "Burt Macklin";
user.mood = "sneaky";
```

## 🧠 API

### 📦 `store(initialState: object)`

Creates a reactive store object. Direct mutations are tracked.

### 📷 `json(store)`

Returns a plain JSON snapshot of the store (cached; unchanged nested objects keep identity across calls; `computed()` values stay fresh when a foreign store changes and repeated calls reuse the same root when those values are unchanged; treat as read-only).

### 👂 `onUpdate(store, callback)`

Calls `callback(newState, oldState)` whenever the store changes. Top-level snapshot `computed()` keys are evaluated values, matching `store.computedKey`. Nested computed keys stay as wrappers; use `json(store)` to evaluate those.

### 🧮 `computed(fn)`

Returns a reactive getter. Automatically re-runs when deps change.

### 🔋 `batch(store, fn, batchName?)` (`jods/batch`)

Batches multiple store updates into a single notification. Import from `jods/batch` so unused apps pay 0 bytes on the main bundle.

```js
import { batch } from "jods/batch";

// Updates are batched: subscribers are notified once after all changes
batch(userStore, () => {
  userStore.name = "Alice";
  userStore.age = 32;
  userStore.location = "San Francisco";
  userStore.preferences.theme = "dark";
}, "update-user-profile"); // Optional batch name for debugging
```

<details>
<summary>Manual <code>beginBatch()</code> / <code>commitBatch()</code></summary>

Alternative API for manual batching when a functional approach isn't suitable. Useful for cases where you need to perform operations over time before committing changes.

```js
import { beginBatch, commitBatch } from "jods/batch";

beginBatch(userStore, "profile-update"); // Optional batch name for debugging

userStore.name = "Bob";
userStore.age = 40;

setTimeout(() => {
  userStore.location = "Chicago";
  commitBatch();
}, 1000);
```

Batch operations are optimized to:

- Support nested batches that properly merge changes up to parent batches
- Keep `computed()` reads fresh during the batch, including mid-batch reads
- Efficiently track and apply changes with minimal overhead
- Notify subscribers only once with all changes consolidated

</details>

### 🔍 `diff(before, after)`

Returns a deep diff object of changes between two snapshots.

### 🕰️ `history(store, options?)` (`jods/history`)

Creates a history tracker with time-travel capabilities. Import from `jods/history` so unused apps pay 0 bytes on the main bundle. Use `throttleMs` to coalesce rapid mutations into one trailing entry per window. See the [Time-Travel Debugging](#time-travel-debugging) section for details.

### 💾 `persist(storage, store, options?)` (`jods/persist`)

Persists store snapshots and **auto-saves on proxy writes** after the initial load. Pass `localStorage` / `sessionStorage` directly, or adapters from `jods/persist/adapters` (`createIndexedDBStorage`, `createFallbackStorage`, `createAPIStorage`, …). For a smaller browser-only bundle, import `persist` from `jods/persist/local` or `jods/persist/session`. `computed()` properties are skipped on save and ignored on load, including computed values inside arrays. General REST/CRUD stays with `fetch`. See the [State Persistence](#state-persistence) section for details.

### 🌐 `sync(socket, store, options?)` (`jods/sync`)

Bidirectional sync over any `SyncSocket`-shaped object (`send` + `onmessage`) - not WebSocket-only. WebSockets, `BroadcastChannel` (via `syncWithBroadcastChannel` or a thin adapter), workers / `MessagePort`, and SSE-in + `fetch` POST-out bridges all work. `computed()` properties are skipped in sync diffs and safely ignored when applying patches. Import from `jods/sync`. See the [Real-Time Synchronization](#real-time-synchronization) section for details.

```js
import { sync } from "jods/sync";

// Basic usage with WebSocket
const socket = new WebSocket("wss://example.com");
const stopSync = sync(socket, store);

// With options for security and performance
const stopSync = sync(socket, store, {
  allowKeys: ["publicData"], // Only sync these properties
  throttleMs: 300, // Limit update frequency
  onError: (err) => console.error("Sync error:", err),
});
```

### 📡 `stream(source, store, options?)` (`jods/stream`)

One-way event streaming into a store by mutating the proxy directly. **Not WebSocket-only** - also `EventSource`, `BroadcastChannel`, `ReadableStream` / NDJSON (`fromLineStream`), `AsyncIterable`, and callback sources. Shipped as a separate entry so unused apps pay 0 bytes. See the [Streaming](https://jods.run/streaming) docs.

```js
import { stream } from "jods/stream";

const socket = new WebSocket("wss://chat.example.com");

const stop = stream(socket, chatStore, {
  into: "messages",
  transform: (m) => JSON.parse(m.data),
});

// later: stop();
```

### 🧩 <a name="zod-integration-detailed"></a>`j` & `jod` (Zod Integration)

`j` and `jod` are aliases providing convenient access to a **curated subset** of Zod's `z` API. This allows for quick use of common Zod functionalities directly through jods, while maintaining the playful naming convention (j/jod is to jods as z is to zod).

**Key Points:**

- You must still install Zod: `pnpm install zod` (or npm/yarn).
- This package develops and tests against Zod 4. The optional peer range remains `zod >= 3`.
- `j`/`jod` expose common Zod methods (e.g., `j.string()`, `j.object()`, `j.optional()`, `j.parse()`).
- For advanced features or methods not available via `j`/`jod`, import and use `z` directly from Zod: `import { z } from 'zod';`.
- Attempting to use a non-exposed Zod method via `j`/`jod` will result in an error, guiding you to use Zod directly and listing the available methods.
- For comprehensive details, see the [Zod Integration Guide](./docs/docs/zod-integration.md).

```js
import { j, jod } from "jods/zod";
// For Remix projects, they are also conveniently exported from:
// import { j, jod } from "jods/remix";
import { z } from "zod"; // Still need to install & import Zod for full functionality!

// Define schemas using j (for exposed methods)
const UserSchema = j.object({
  id: j.string().uuid(),
  name: j.string().min(2),
  email: j.string().email().optional(),
});

// For non-exposed or more complex schemas, use z:
const AdvancedSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("a"), a: z.string() }),
  z.object({ type: z.literal("b"), b: z.number() }),
]);
```

## 📚 Example: API Ready Snapshot

```js
app.get("/api/user", (req, res) => {
  res.json(json(user));
});
```

## 📊 Comparison with other libraries

It's just an object (kind of) with some helper methods 🤷

### JODS vs [Zustand](https://github.com/pmndrs/zustand) vs [Preact Signals](https://preactjs.com/guide/v10/signals/)

| Feature               | jods                              | [Zustand](https://github.com/pmndrs/zustand)             | [Preact Signals](https://preactjs.com/guide/v10/signals/) |
| --------------------- | --------------------------------- | -------------------------------------------------------- | --------------------------------------------------------- |
| Framework Dependency  | 🙌 None                           | React-only                                               | Preact-only                                               |
| State Access          | Proxied object (`store.foo`)      | Hook (`useStore`)                                        | Signal `.value` or JSX unwrap                             |
| Updates               | Direct mutation (`store.foo = x`) | Direct mutation                                          | `signal.value = x`                                        |
| Computed Values       | ✅ via `computed()`               | 😬 with selector functions                               | ✅ via `computed()`                                       |
| Built-in JSON         | ✅ deep clone & computed eval     | ❌ (manual)                                              | ❌ (manual or serialize signals)                          |
| Built-in diff         | ✅                                | ❌                                                       | ❌                                                        |
| Dev Tools             | Not yet                           | ✅ [Zustand](https://github.com/pmndrs/zustand) DevTools | ❌                                                        |
| Middleware            | 🔮 Planned                        | ✅                                                       | ❌                                                        |
| Conceptual Simplicity | ✅ very small mental model        | ✅ (no actions/selectors)                                | ❌ (signals take time to grok)                            |

### On [Zustand](https://github.com/pmndrs/zustand) vs [Redux](https://redux.js.org/)

**[Zustand](https://github.com/pmndrs/zustand)** is popular because it ditched [Redux](https://redux.js.org/)'s ceremony. No need for:

- action creators<sup>\*\*</sup>
- switch statements<sup>\*\*</sup>
- reducers<sup>\*\*</sup>

\*\* [Redux Toolkit](https://redux-toolkit.js.org/tutorials/quick-start) state slices help reduce this boilerplate.

**Jods** takes that even further by saying:

- Just use the object, and subscribe if you care.
- It's like `useState`, but global and smarter.

## 🗺️ Roadmap

- ~~Add time-travel debugging (`jods/history`)~~ ✅ Implemented!
- ~~Built-in persistence (`jods/persist`)~~ ✅ Implemented!
- ~~Remote syncing (`jods/sync`)~~ ✅ Implemented!
- Enhanced developer tools and visualization
- Server-side rendering optimizations
- ~~Data streaming and real-time subscriptions~~ ✅ Implemented! (`jods/stream`)

## 📚 Documentation

The project documentation is built with Docusaurus and can be run locally:

```bash
# Navigate to docs directory
cd docs

# Start the development server
pnpm start
```

### Available Documentation

- **Tutorials**

  - [Quickstart - Acorn Counter (5-10 min)](https://jods.run/tutorials/quickstart)
  - [Build an LLM Chat Portal (~30 min)](https://jods.run/tutorials/llm-portal)

- **Core Guides**

  - [Getting Started](https://jods.run/intro)
  - [API Reference](https://jods.run/api-reference)
  - [Framework Integrations](https://jods.run/guides/framework-integrations)
  - [Web Components](https://jods.run/guides/web-components)
  - [Time-Travel Debugging](https://jods.run/time-travel-debugging)

Please visit the [full documentation site](https://jods.run/) for complete details on all features and APIs.

---

# Advanced Topics

## 🕰️ Time-Travel Debugging

JODS includes time-travel debugging capability, allowing you to track state changes and jump back to previous states. Import from `jods/history`. In-place nested writes and array mutators record the same way as top-level assignments. Pass `throttleMs` to coalesce rapid mutations into one trailing entry per window.

```js
import { store, json } from "jods";
import { history } from "jods/history";

// Create a store
const counter = store({ count: 0 });

// Create a history tracker
const counterHistory = history(counter);

// Make some changes
counter.count = 1;
counter.count = 2;
counter.count = 3;

// Time travel to first state
counterHistory.travelTo(0);
console.log(json(counter)); // { count: 0 }

// Move forward
counterHistory.forward();
console.log(json(counter)); // { count: 1 }

// Jump to latest state
counterHistory.travelTo(counterHistory.getEntries().length - 1);
console.log(json(counter)); // { count: 3 }
```

Coalesce typing or other bursty updates:

```js
const counterHistory = history(counter, { throttleMs: 50 });
counter.count = 1;
counter.count = 2;
counter.count = 3;
// After 50ms: one trailing entry with count 3 (plus the initial snapshot)
```

`throttleMs` omitted, `<= 0`, or non-finite records immediately. `back()`, `forward()`, `travelTo()`, and `clear()` flush a pending window first. `destroy()` drops any pending timer.

<details>
<summary>React Debugger component</summary>

```jsx
import { store } from "jods";
import { useJods, createDebugger } from "jods/react";

// Create a store
const appStore = store({ count: 0 });

// Create a debugger component
const AppDebugger = createDebugger(appStore, {
  position: "bottom", // or 'right'
  showDiff: true,
  maxEntries: 50,
});

function App() {
  const state = useJods(appStore);

  return (
    <div>
      <h1>Count: {state.count}</h1>
      <button onClick={() => state.count++}>Increment</button>

      {/* Add the debugger component (only included in development) */}
      <AppDebugger />
    </div>
  );
}
```

</details>

### ⚡ Batched Updates for Performance

When making multiple updates to a store, use batching to improve performance by reducing the number of notification callbacks:

```ts
import { store, onUpdate } from "jods";
import { batch, beginBatch, commitBatch } from "jods/batch";

const userProfile = store({
  name: "John",
  age: 30,
  location: "New York",
  preferences: {
    theme: "light",
    notifications: true,
  },
});

// Without batching, this triggers 3 separate updates
onUpdate(userProfile, () => console.log("Profile updated!")); // Will log 3 times

userProfile.name = "Alice"; // First update
userProfile.age = 32; // Second update
userProfile.location = "Chicago"; // Third update

// With batching, all changes are applied in a single update
batch(userProfile, () => {
  userProfile.name = "Bob";
  userProfile.age = 35;
  userProfile.location = "San Francisco";
  userProfile.preferences.theme = "dark";
}, "update-profile"); // Optional name for debugging

// Logs just once after all changes are applied
```

<details>
<summary>Manual <code>beginBatch()</code> / <code>commitBatch()</code> over time</summary>

```ts
// Start batching updates but don't apply them immediately
beginBatch(userProfile, "profile-update");

// Make some changes (no notifications yet)
userProfile.name = "Charlie";
userProfile.age = 40;

// Later, maybe in a callback or after an async operation
setTimeout(() => {
  // Make more changes
  userProfile.location = "Austin";
  userProfile.preferences.notifications = false;

  // Now commit all changes at once and notify subscribers
  commitBatch();
}, 1000);
```

</details>

Batching provides these key benefits:

- **Performance**: Reduces render cycles in UI frameworks
- **Consistency**: Ensures subscribers only see the final state
- **Atomicity**: All related changes are applied together
- **Computed Values**: Computed properties are only evaluated once

Use the optional batch name parameter for easier debugging.

## 🌐 Real-Time Synchronization

JODS includes a sync API for bidirectional state synchronization. Any `SyncSocket` (`send` + `onmessage`) works - WebSockets, BroadcastChannel adapters, workers, or custom bridges. `computed()` properties are skipped in outgoing diffs and ignored on incoming patches, so synced stores can keep derived values locally:

```js
import { store } from "jods";
import { sync } from "jods/sync";

// Create a store
const chatStore = store({
  messages: [],
  users: [],
  status: "disconnected",
});

// Connect to WebSocket
const socket = new WebSocket("wss://chat-server.example.com");

// Start syncing with security and performance options
const stopSync = sync(socket, chatStore, {
  // Only sync specific properties for security
  allowKeys: ["messages", "users", "status"],

  // Never sync sensitive data even if nested under allowed keys
  sensitiveKeys: ["users.*.password", "users.*.email"],

  // Throttle updates to reduce network traffic
  throttleMs: 300,

  // Error handling
  onError: (err) => {
    console.error("Sync error:", err);
    chatStore.status = "error";
  },
});

// Updates to the store will be sent to the server
chatStore.messages.push({
  id: Date.now(),
  user: "User1",
  text: "Hello world",
  timestamp: Date.now(),
});

// And updates from the server will be applied to the store

// When done, clean up
stopSync();
socket.close();
```

<details>
<summary>Full React WebSocket chat app</summary>

```jsx
import { useEffect, useState } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/react";

// Create a store
const chatStore = store({
  messages: [],
  users: [],
  status: "disconnected",
});

function ChatApp() {
  const state = useJods(chatStore);

  // Set up WebSocket connection
  useEffect(() => {
    const socket = new WebSocket("wss://chat-server.example.com");

    socket.addEventListener("open", () => {
      chatStore.status = "connected";
    });

    socket.addEventListener("close", () => {
      chatStore.status = "disconnected";
    });

    // Start syncing
    const stopSync = sync(socket, chatStore);

    // Clean up
    return () => {
      stopSync();
      socket.close();
    };
  }, []);

  return (
    <div>
      <div className={`status ${state.status}`}>{state.status}</div>

      <div className="messages">
        {state.messages.map((msg) => (
          <div key={msg.id} className="message">
            <strong>{msg.user}:</strong> {msg.text}
          </div>
        ))}
      </div>

      <button
        onClick={() => {
          chatStore.messages.push({
            id: Date.now(),
            user: "Me",
            text: `Message at ${new Date().toLocaleTimeString()}`,
            timestamp: Date.now(),
          });
        }}
      >
        Send Message
      </button>
    </div>
  );
}
```

</details>

<details>
<summary>BroadcastChannel cross-tab sync</summary>

```js
// In each tab
import { store } from "jods";
import { syncWithBroadcastChannel } from "jods/sync";

const sharedStore = store({
  theme: "light",
  count: 0,
  user: {
    name: "Anonymous",
    preferences: {},
  },
});

// Helper adapts BroadcastChannel to SyncSocket (send -> postMessage)
const stopSync = syncWithBroadcastChannel(sharedStore, "app-state");

// Changes in one tab will automatically update in other tabs
sharedStore.count++;
sharedStore.theme = "dark";
sharedStore.user.preferences.fontSize = 16;
```

</details>

The sync API provides advanced features for security, performance, and customization:

- **Security**: Control what data can be synced with `allowKeys`, `allowPaths`, and `sensitiveKeys`
- **Performance**: Optimize network usage with `throttleMs` and efficient change detection
- **Validation**: Validate incoming data with `validateSchema` or `onPatchReceive` callback
- **Customization**: Transform data with filter functions and callbacks
- **Multiplexing**: Use multiple stores over one connection with the `prefix` option

See the full [Sync API Documentation](https://jods.run/sync/api-reference) for more details.

## 🖼️ Framework Integrations

### ⚛️ React

```jsx
import { store } from "jods";
import { useJods } from "jods/react";

const todoStore = store({
  items: [],
  filter: "all",
});

function Todos() {
  const todos = useJods(todoStore);

  return (
    <div>
      {/* Only re-renders when todos.items changes */}
      <ul>
        {todos.items.map((item) => (
          <li key={item.id}>{item.text}</li>
        ))}
      </ul>
    </div>
  );
}
```

### ⚡ Preact

```jsx
import { store } from "jods";
import { useJods } from "jods/preact";

const todoStore = store({
  items: [],
  filter: "all",
});

function Todos() {
  const todos = useJods(todoStore);

  return (
    <div>
      <ul>
        {todos.items.map((item) => (
          <li key={item.id}>{item.text}</li>
        ))}
      </ul>
    </div>
  );
}
```

### 💿 Remix / React Router

Short path: see the [Remix Integration Guide](https://jods.run/remix) and [React Router Integration](./docs/docs/react-router/index.md).

<details>
<summary>Full Remix loader / action example</summary>

```jsx
// Define a store in app/jods/user.jods.ts
import { defineStore, j, jod } from "jods/remix";
import { z } from "zod";
// j and jod are conveniently exported from jods/remix

export const user = defineStore({
  name: "user",
  schema: z.object({
    name: z.string(),
    email: z.string().email(),
  }),
  handlers: {
    async updateProfile({ current, form }) {
      return {
        ...current,
        name: form.get("name"),
        email: form.get("email"),
      };
    },
  },
  loader: async () => {
    // Load user data from database
    return { name: "Burt Macklin", email: "burt.macklin@fbi.pawnee.city" };
  },
});

// Use in your route component
import { useJodsStore, useJodsForm } from "jods/remix";
import { user } from "~/jods/user.jods";

export default function Profile() {
  const userData = useJodsStore(user);
  const { Form } = useJodsForm(user, "updateProfile");

  return (
    <div>
      <h1>Profile</h1>
      <Form>
        <input name="name" defaultValue={userData.name} />
        <input name="email" defaultValue={userData.email} />
        <button type="submit">Update Profile</button>
      </Form>
    </div>
  );
}
```

Key features of the Remix / React Router integrations:

- Server-client hydration from loaders
- Built-in form utilities with validation
- Full TypeScript and Zod schema support with `z`, `j`, or `jod`
- Optimistic updates via `useJodsFetchers`

</details>

## 📦 Exports

jods is organized into distinct modules for better tree-shaking. Unused opt-in entries add **0 B**. Measured gzip sizes from `main` ([bundle size guide](https://jods.run/bundle-size)):

| Entry point | Purpose | Notes / Gzip |
| --- | --- | --- |
| `jods` | Core `store`, `computed`, `json`, `diff`, `onUpdate` | `{ store }` **4.37 kB**; full main **5.93 kB** |
| `jods/batch` | Coalesced `batch` / `beginBatch` / `commitBatch` | **1.5 kB** |
| `jods/element` | `JodsElement` + `define` | **1.71 kB** |
| `jods/h` | Tiny hyperscript (HTML elements only) | **401 B** |
| `jods/html` | Tagged-template `html` + in-place `render` | **2.93 kB** |
| `jods/list` | Keyed `reconcileList` for Web Component rows | **522 B** |
| `jods/history` | Time-travel debugging | **2.85 kB** |
| `jods/persist` | State persistence | **2.81 kB** |
| `jods/persist/local` | Lean `localStorage` persistence | **709 B** |
| `jods/persist/session` | Lean `sessionStorage` persistence | **709 B** |
| `jods/persist/adapters` | Storage adapters | **1.35 kB** |
| `jods/sync` | Bidirectional sync over any `SyncSocket` | **3.71 kB** |
| `jods/stream` | One-way streaming from many source types | **3.01 kB** |
| `jods/zod` | `j` / `jod` Zod aliases (peer: `zod`) | **1.20 kB** |
| `jods/react` | React hooks (peers excluded) | **7.89 kB** |
| `jods/preact` | Preact hooks (peers excluded) | **7.85 kB** |
| `jods/remix` | Remix loaders / forms / hydration | **11.65 kB** |
| `jods/react-router` | Same model for `react-router` ≥ 7 | **11.13 kB** |

### Modular Entry-Point Map

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/readme-modules-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/readme-modules-light.svg">
    <img alt="jods modular entry-point map: core plus UI, State, and Realtime modules" src="assets/readme-modules-light.svg" width="100%">
  </picture>
</div>

Always import from the specific module path rather than relying on nested imports to ensure proper bundling.

## 💾 State Persistence

`persist()` loads a snapshot, then **auto-saves on proxy writes**. Use `localStorage`, `sessionStorage`, or adapters from `jods/persist/adapters` (`createIndexedDBStorage`, `createFallbackStorage`, `createAPIStorage`). For simple browser storage, `jods/persist/local` and `jods/persist/session` ship a store-first API with a smaller bundle. `computed()` properties are skipped on save and ignored on load, including computed values inside arrays. General REST/CRUD stays with `fetch`.

```js
import { store } from "jods";
import { persist } from "jods/persist/local";

// Create a store
const counter = store({ count: 0 });

// Persist to localStorage (SSR-safe; returns a no-op when storage is unavailable)
const cleanup = persist(counter, "counter-app");

// Update the store - changes automatically persist to localStorage
counter.count = 5;

// To stop persistence
cleanup();
```

Use full `jods/persist` when you need custom adapters, multi-store keys, validation, or nested filters:

```js
import { persist } from "jods/persist";

const cleanupFull = persist(localStorage, counter, { key: "counter-app" });
```

<details>
<summary>IndexedDB, fallback, and API adapters</summary>

```js
import { store } from "jods";
import { persist } from "jods/persist";
import {
  createIndexedDBStorage,
  createFallbackStorage,
  createAPIStorage,
  createMemoryStorage,
} from "jods/persist/adapters";

const settings = store({ theme: "light" });

persist(createIndexedDBStorage("myAppDB", "settings"), settings, {
  key: "settings",
});

persist(
  createFallbackStorage([localStorage, sessionStorage, createMemoryStorage()]),
  settings,
  { key: "settings" }
);

// Server snapshots via PUT/GET/DELETE under endpoint/key
persist(
  createAPIStorage("https://api.example.com/state", "user-auth-token"),
  settings,
  { key: "settings" }
);
```

</details>

<details>
<summary>Custom async storage adapter</summary>

```js
import { store } from "jods";
import { persist } from "jods/persist";

// Create a store
const userPrefs = store({ theme: "light", fontSize: 16 });

// Custom async storage adapter
const asyncStorage = {
  getItem: async (key) => {
    // Fetch from API or IndexedDB
    const response = await fetch(`/api/userPrefs/${key}`);
    return response.json();
  },
  setItem: async (key, value) => {
    // Save to API or IndexedDB
    await fetch(`/api/userPrefs/${key}`, {
      method: "POST",
      body: JSON.stringify(value),
    });
  },
  removeItem: async (key) => {
    // Delete from API or IndexedDB
    await fetch(`/api/userPrefs/${key}`, {
      method: "DELETE",
    });
  },
};

// Persist with async storage
persist(asyncStorage, userPrefs, { key: "user-prefs" });
```

</details>

<details>
<summary>React <code>usePersist</code></summary>

```jsx
import { store } from "jods";
import { useJods, usePersist } from "jods/react";

// Create a store
const appSettings = store({ theme: "dark", notifications: true });

function App() {
  // Use the store
  const settings = useJods(appSettings);

  // Persist with localStorage
  usePersist(localStorage, appSettings, { key: "app-settings" });

  return (
    <div className={`app ${settings.theme}`}>
      <h1>Settings</h1>
      <button
        onClick={() =>
          (settings.theme = settings.theme === "dark" ? "light" : "dark")
        }
      >
        Toggle Theme
      </button>
    </div>
  );
}
```

</details>

## MCP server for coding agents

A local stdio MCP server lives in [`packages/mcp`](./packages/mcp). It reads installed `jods` declarations and `dist/` files so agents can look up APIs, examples, patterns, usage findings, and gzip sizes without adding bytes to any `jods` runtime entry.

```bash
pnpm build
cd packages/mcp
pnpm install
pnpm build
node dist/index.js
```

See [`packages/mcp/README.md`](./packages/mcp/README.md) for editor setup and the tool list.

## 🤝 Contributing

We love your input! We want to make contributing to `jods` as easy and transparent as possible, whether it's:

- [Reporting a bug](https://github.com/clamstew/jods/issues/new?template=bug_report.yml)
- [Discussing the current state of the code](https://github.com/clamstew/jods/issues/new?template=question_discussion.yml)
- [Submitting a fix](https://github.com/clamstew/jods/compare)
- [Proposing new features](https://github.com/clamstew/jods/issues/new?template=feature_request.yml)
- Or pick a form from [/issues/new/choose](https://github.com/clamstew/jods/issues/new/choose)
- Becoming a maintainer

We use GitHub to host code, to track issues and feature requests, as well as accept pull requests.

We actively welcome your pull requests:

1. Fork the repo and create your branch from `main`.
2. If you've added code that should be tested, add tests.
3. If you've changed APIs, update the documentation.
4. Ensure the test suite passes.
5. Make sure your code lints.
6. Issue that pull request!

For more details, check out our [Contributing Guide](./CONTRIBUTING.md).

## 📝 License

[MIT](./LICENSE)
