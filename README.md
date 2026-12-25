<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/clamstew/jods/main/docs/static/img/favicon/dark/favicon-dark-512.png">
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/clamstew/jods/main/docs/static/img/favicon/light/favicon-light-512.png">
    <img alt="jods logo" src="https://raw.githubusercontent.com/clamstew/jods/main/docs/static/img/favicon/light/favicon-light-512.png" width="96">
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
[![MIT License](https://img.shields.io/badge/license-MIT-2c241b?style=flat-square)](https://github.com/clamstew/jods/blob/main/LICENSE)

[Docs](https://jods.run) · [Web Components](https://jods.run/guides/web-components) · [API Reference](https://jods.run/api-reference) · [Examples](https://jods.run/examples)

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/clamstew/jods/main/assets/readme-hero-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/clamstew/jods/main/assets/readme-hero-light.png">
    <img alt="jods - store() → mutate → json()" src="https://raw.githubusercontent.com/clamstew/jods/main/assets/readme-hero-light.png" width="100%">
  </picture>
</div>

> ⚠️ **Use version 4 or 5, not 3.4 or older.** In older versions, `sync` can send keys you marked as private, and opening a second tab can make `persist` lose an edit. [Details](https://github.com/clamstew/jods/issues/340)
>
> jods is young and largely written by AI agents.

**jods is state and Web Components for JavaScript.** Your state is a plain object. Change it, and every component that shows it updates.

Already have an app in React or another framework? [Use only the store](#-already-have-a-framework), and move over one component at a time, or not at all.

### Quick example

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const stash = store({ acorns: 0 });

class AcornStash extends JodsElement {
  render() {
    return html`
      <b>${stash.acorns}</b>
      <button @click=${() => stash.acorns++}>
        Add an acorn
      </button>
    `;
  }
}
AcornStash.define("acorn-stash");
```

```html
<acorn-stash></acorn-stash>
```

That is a complete component. It works in a plain HTML page ([without a build step](https://jods.run/tutorials/quickstart#no-build-html-note) too) and inside React, Vue or Svelte. You do not subscribe or clean up, and only the parts that changed are updated, so focus and typed text stay.

In our [comparison with hand-written components](https://jods.run/guides/web-components#by-hand), jods needed less than half the code. By hand is smaller and faster, so for one tiny widget you may not need jods.

## 📦 Installation

```bash
npm install jods
# or: pnpm add jods / yarn add jods
```

## 🧱 Web Components

`render()` reads your stores and returns HTML. When a value it read changes, it runs again. See the [guide](https://jods.run/guides/web-components) for inputs, lists, props, styling and tests.

Keep each component class in its own file, and call `MyElement.define("my-element")` after the class.

Server-rendered HTML: import `html` from `jods/html/hydrate` and set `static hydrate = true` to adopt matching markup on connect, so `@click` works immediately and later updates keep focus ([details](https://jods.run/guides/web-components-reference#static-hydrate)).

<details>
<summary><b>Two smaller ways to write a component</b></summary>

<br>

`jods/html` updates the elements in place, so `render()` is all you need. Without it, you keep the elements yourself, in two steps:

- **`build(root)` runs once.** Make the elements here.
- **`render()` runs on every change.** Update their text and properties here.

**With `jods/h`** (6.54 kB in total with your store, against 9.20 kB for `jods/html`):

```js
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { stash } from "./stores";

class AcornStash extends JodsElement {
  build(root) {
    this.count = h("b");
    root.append(this.count, h("button", { onclick: () => stash.acorns++ }, "Add an acorn"));
  }
  render() {
    this.count.textContent = stash.acorns;
  }
}
AcornStash.define("acorn-stash");
```

**With only `jods/element`** (6.27 kB), make the elements with `document.createElement` instead of `h`.

For lists in these two, `reconcileList(parent, items, keyOf, render)` from `jods/list` keeps the row elements when the order changes.

</details>

## 🔌 Already have a framework?

**Use the store on its own.** `jods/element` and `jods/html` are separate imports, so you do not ship what you do not use.

```js
import { store, computed, json, onUpdate } from "jods";

const user = store({
  firstName: "Pip",
  lastName: "Hazel",
  fullName: computed(() => `${user.firstName} ${user.lastName}`),
});

onUpdate(user, () => console.log(json(user))); // runs now, and after every change
user.firstName = "Dewey"; // fullName is now "Dewey Hazel"
```

In React or Preact, read the store with one hook:

```jsx
import { store } from "jods";
import { useJods } from "jods/react"; // or "jods/preact"

const stash = store({ acorns: 0 });

function AcornStash() {
  const { acorns } = useJods(stash);
  return <button onClick={() => stash.acorns++}>Acorns: {acorns}</button>;
}
```

**To move over step by step,** put your state in a store first. Then replace one component at a time with a custom element. `<acorn-stash>` works inside your React app, and both read the same store.

- **React and Preact:** `useJods`. Tested with React 19 and Preact 11; React 16.8 and Preact 10 or later should work. [Guide](https://jods.run/guides/framework-integrations)
- **Remix and React Router:** loaders, forms, hydration and optimistic updates. [Remix](https://jods.run/remix) · [React Router](https://jods.run/react-router)

## ✨ Features

| | |
| --- | --- |
| 🧱 **Web Components** | `jods/element` + `jods/html`, or `jods/h` / `jods/list` for the smallest bundle |
| ☁️ **Zero dependencies** | Tiny core; ESM + CJS |
| 🔄 **Reactive `store()`** | Direct mutation + `onUpdate` / `subscribe` |
| 🧮 **`computed()`** | Built-in derived values |
| 📸 **`json()` snapshots** | Cached, structural sharing |
| 🔍 **`diff()`** | Change detection baked in |
| 🔋 **Batched updates** | `batch(store, fn)` from `jods/batch` |
| 🌍 **Localization** | Opt-in `jods/i18n` over a plain locale + messages store |
| ⚛️ **React / Preact** | `useJods` via `useSyncExternalStore` |
| 💿 **Remix / React Router** | Loaders, forms, hydration, optimistic updates |
| 💾 **Persist** | `jods/persist`, lean `jods/persist/local` / `session` / `indexeddb`, adapters |
| 🕰️ **History** | Undo and redo, with reactive `canUndo` / `canRedo` (`jods/history`) |
| 🌐 **Sync / Stream** | Bidirectional sync + one-way event streaming |
| 🧩 **Zod-friendly** | `j` / `jod` aliases (`jods/zod`) |
| 🛡️ **TypeScript** | Full type definitions |

## 📦 Subpaths & bundle size

Import only what you use. The size is what the main import of each row adds to an app that already has `store`, minified and gzipped. React, Preact, React Router, Remix and Zod are not counted.

More: [Bundle size](https://jods.run/bundle-size) · [API reference](https://jods.run/api-reference).

| Subpath | Key exports | Adds (gzip) | Docs |
| --- | --- | ---: | --- |
| `jods` | `{ store }`, `computed`, `json`, `diff`, `onUpdate` | **4.48 kB** with only `store` | [API](https://jods.run/api-reference) |
| `jods/batch` | `batch`, `beginBatch`, `commitBatch` | +892 B | [Batch](https://jods.run/batch) |
| `jods/i18n` | `i18n` | +474 B | [Localization](https://jods.run/i18n) |
| `jods/element` | `JodsElement`, `define` | +1.79 kB | [Web Components](https://jods.run/guides/web-components) |
| `jods/html` | `html` | +2.99 kB | [Web Components](https://jods.run/guides/web-components) |
| `jods/html/hydrate` | `html`, `render` | +4.17 kB | [Web Components](https://jods.run/guides/web-components-reference#static-hydrate) |
| `jods/h` | `h` | +289 B | [Web Components](https://jods.run/guides/web-components) |
| `jods/list` | `reconcileList` | +396 B | [Web Components](https://jods.run/guides/web-components#lists-and-inputs) |
| `jods/history` | `history` | +3.54 kB | [Time-travel](https://jods.run/time-travel-debugging) |
| `jods/persist` | `persist` | +4.06 kB | [Persistence](https://jods.run/state-persistence) |
| `jods/persist/local` | `persist` (lean `localStorage`) | +1.02 kB | [Persistence](https://jods.run/state-persistence) |
| `jods/persist/session` | `persist` (lean `sessionStorage`) | +627 B | [Persistence](https://jods.run/state-persistence) |
| `jods/persist/indexeddb` | `persist` (lean IndexedDB, `Promise<() => void>`) | +1.25 kB | [Persistence](https://jods.run/state-persistence) |
| `jods/persist/adapters` | `createIndexedDBStorage` and others | +295 B | [Storage adapters](https://jods.run/storage-adapters) |
| `jods/sync` | `sync` | +4.63 kB | [Sync](https://jods.run/sync/api-reference) |
| `jods/stream` | `stream` | +2.33 kB | [Streaming](https://jods.run/streaming) |
| `jods/zod` | `j`, `jod` (peer: `zod`) | +32 B | [Zod](https://jods.run/zod-integration) |
| `jods/react` | `useJods` | +200 B | [Frameworks](https://jods.run/guides/framework-integrations) |
| `jods/preact` | `useJods` | +118 B | [Frameworks](https://jods.run/guides/framework-integrations) |
| `jods/react-router` | `defineStore`, `useJods` | +3.62 kB | [React Router](https://jods.run/react-router) |
| `jods/remix` | `defineStore`, `useJods` | +3.59 kB | [Remix](https://jods.run/remix) |

## 💾 Save and check data

```js
import { store } from "jods";
import { persist } from "jods/persist/local"; // or "jods/persist/session"; "jods/persist/indexeddb" is async

const settings = store({ theme: "dark" });
persist(settings, "app-settings"); // still there after a reload
```

`j` from `jods/zod` is [Zod](https://jods.run/zod-integration), for checking data from outside (install `zod` separately).

## 📊 Comparison

| Feature | jods | [Zustand](https://github.com/pmndrs/zustand) | [Preact Signals](https://preactjs.com/guide/v10/signals/) |
| --- | --- | --- | --- |
| Framework dependency | None | None (`zustand/vanilla`); hook for React | None (`signals-core`); packages for Preact and React |
| State access | Proxied object (`store.foo`) | Hook or `getState()` | `signal.value` |
| Updates | Direct mutation (`store.foo = x`) | `set()` | `signal.value = x` |
| Computed values | ✅ `computed()` | Selectors | ✅ `computed()` |
| Plain data | ✅ `json()` | ✅ `getState()` | Per signal: `toJSON()` |
| Built-in diff | ✅ `diff()` | ❌ | ❌ |
| Mental model | Plain object + helpers | Store + `set()` | Signals |

jods keeps the mental model small: mutate the object, subscribe if you care, snapshot with `json()` when you need a payload. More context: [Comparison](https://jods.run/comparison).

## 📚 Documentation

Primary docs live at [jods.run](https://jods.run):

- **Tutorials**
  - [Quickstart - Acorn Counter](https://jods.run/tutorials/quickstart)
  - [Build an LLM Chat Portal](https://jods.run/tutorials/llm-portal)
- **Core**
  - [Getting started](https://jods.run/intro)
  - [API reference](https://jods.run/api-reference)
  - [Bundle size](https://jods.run/bundle-size)
  - [Comparison](https://jods.run/comparison)
- **Guides**
  - [Web Components](https://jods.run/guides/web-components)
  - [Framework integrations](https://jods.run/guides/framework-integrations)
  - [Undo and time travel](https://jods.run/time-travel-debugging)
  - [State persistence](https://jods.run/state-persistence)
  - [Streaming](https://jods.run/streaming)
  - [Zod integration](https://jods.run/zod-integration)

Browse docs source on GitHub: [`docs/docs`](https://github.com/clamstew/jods/tree/main/docs/docs).

## 🤖 MCP server for coding agents

Local stdio MCP server for agents that write jods apps. It reads installed declarations and `dist/` files. It is a separate package, so it is never part of your app.

Build it from the repository:

```bash
git clone https://github.com/clamstew/jods && cd jods && pnpm install && pnpm build
cd packages/mcp && pnpm install && pnpm build
```

Then point your agent at `packages/mcp/dist/index.js`. See [`packages/mcp/README.md`](https://github.com/clamstew/jods/blob/main/packages/mcp/README.md) and the [LLM portal tutorial](https://jods.run/tutorials/llm-portal#jods-mcp).

## 🗺️ Roadmap

See open ideas, bugs, and accepted proposals on [GitHub Issues](https://github.com/clamstew/jods/issues).

## 🤝 Contributing

Issues and PRs are welcome:

- [Report a bug](https://github.com/clamstew/jods/issues/new?template=bug_report.yml)
- [Ask a question](https://github.com/clamstew/jods/issues/new?template=question_discussion.yml)
- [Propose a feature](https://github.com/clamstew/jods/issues/new?template=feature_request.yml)
- Or pick a form from [issues/new/choose](https://github.com/clamstew/jods/issues/new/choose)

Fork, branch from `main`, add tests for behavior changes, and open a PR. See [CONTRIBUTING.md](https://github.com/clamstew/jods/blob/main/CONTRIBUTING.md) for the full process.

## 📝 License

[MIT](https://github.com/clamstew/jods/blob/main/LICENSE)
