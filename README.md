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

[Docs](https://jods.run) · [Web Components](https://jods.run/guides/web-components) · [API Reference](https://jods.run/api-reference) · [Examples](https://jods.run/intro)

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/clamstew/jods/main/assets/readme-hero-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/clamstew/jods/main/assets/readme-hero-light.png">
    <img alt="jods - store() → mutate → json()" src="https://raw.githubusercontent.com/clamstew/jods/main/assets/readme-hero-light.png" width="100%">
  </picture>
</div>

> ⚠️ **Use version 4, not 3.4 or older.** In older versions, `sync` can send keys you marked as private, and opening a second tab can make `persist` lose an edit. [Details](https://github.com/clamstew/jods/issues/340)
>
> jods is young and largely written by AI agents.

**jods** is plain-object, JSON-serializable reactive state for JavaScript.
Mutate the object directly, subscribe when you care, and take `json()` snapshots when you need a clean payload.
Thin Web Components (`jods/element` plus optional markup helpers) sit on the same stores without a framework tax.

### Quick example

```js
import { store, computed, json, onUpdate } from "jods";

const user = store({
  firstName: "Pip",
  lastName: "Hazel",
  fullName: computed(() => `${user.firstName} ${user.lastName}`),
});

onUpdate(user, (next) => {
  console.log(json(next));
});

user.firstName = "Dewey";
// -> { firstName: "Dewey", lastName: "Hazel", fullName: "Dewey Hazel" }
```

In TypeScript, give the function a return type: `computed((): string => ...)`.

## 📦 Installation

```bash
npm install jods
# or: pnpm add jods / yarn add jods
```

## ✨ Features

| | |
| --- | --- |
| ☁️ **Zero dependencies** | Tiny core; ESM + CJS |
| 🔄 **Reactive `store()`** | Direct mutation + `onUpdate` / `subscribe` |
| 🧮 **`computed()`** | Built-in derived values |
| 📸 **`json()` snapshots** | Cached, structural sharing |
| 🔍 **`diff()`** | Change detection baked in |
| 🔋 **Batched updates** | `batch(store, fn)` from `jods/batch` |
| 🌍 **Localization** | Opt-in `jods/i18n` over a plain locale + messages store |
| 🧱 **Web Components** | `jods/element` + optional `jods/html` / `jods/h` / `jods/list` |
| ⚛️ **React / Preact** | `useJods` via `useSyncExternalStore` |
| 💿 **Remix / React Router** | Loaders, forms, hydration, optimistic updates |
| 💾 **Persist** | `jods/persist`, lean `jods/persist/local` / `session` / `indexeddb`, adapters |
| 🕰️ **History** | Time-travel debugging with reactive `canBack` / `canForward` (`jods/history`) |
| 🌐 **Sync / Stream** | Bidirectional sync + one-way event streaming |
| 🧩 **Zod-friendly** | `j` / `jod` aliases (`jods/zod`) |
| 🛡️ **TypeScript** | Full type definitions |

## 🧱 Web Components

Native custom elements that bridge plain jods stores into the DOM. `JodsElement.render()` auto-tracks store reads, so the element repaints when those stores change. Opt in with `static hydrate = true` to keep existing Light DOM or open Declarative Shadow DOM until the first update (pair open DSD with `static shadow = true`). Until then, events in the template do nothing: [HTML from a server](https://jods.run/guides/web-components-reference#static-hydrate).

There are three ways to write one. Start with the first. Sizes are gzipped ([details](https://jods.run/bundle-size)). Keep `JodsElement` classes in their own files.

#### 1. `jods/html` - recommended default (**3.10 kB** alone, **4.86 kB** with `jods/element`)

```js
// counter-card.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { counter } from "./stores";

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

#### 2. `jods/h` - smaller drop-in swap (**988 B** alone, **2.8 kB** with `jods/element`)

```js
// counter-card.ts
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { counter } from "./stores";

class XCounter extends JodsElement {
  render() {
    return [
      h("button", { onclick: () => counter.count-- }, "-"),
      " ",
      h("b", null, () => counter.count),
      " ",
      h("button", { onclick: () => counter.count++ }, "+"),
    ];
  }
}
XCounter.define("x-counter");
```

Wrap what changes in a function: `() => counter.count`. Then `render()` runs once and only that text changes, so buttons and inputs keep their focus.

#### 3. Plain `jods/element` - raw DOM (**1.99 kB**)

`build()` makes the elements, once. `render()` puts the values in, on every change.

```js
// counter-card.ts
import { JodsElement } from "jods/element";
import { counter } from "./stores";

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

Prefer `MyEl.define("tag")` after the class body. Explicit `store` / `stores` remain supported for custom stores and for stores that should repaint even when a given render does not read them.

Keyed lists (TodoList, feeds) use optional `jods/list` (**554 B**). `reconcileList(parent, items, keyOf, render)` reuses row nodes across reorder, insert, and delete.

See [Using jods with Web Components](https://jods.run/guides/web-components).

## 📦 Subpaths & bundle size

Import only what you use. Each row is a separate import.

Sizes are minified and gzipped, and do not include `react`, `preact`, `react-router`, `@remix-run/*` or `zod`. To measure them yourself, clone the repository and run `pnpm install && pnpm build && pnpm size`.

Full detail: [Bundle size](https://jods.run/bundle-size) · [API reference](https://jods.run/api-reference).

| Subpath | Key exports | Size (gzip) | Docs |
| --- | --- | ---: | --- |
| `jods` | `{ store }`, `computed`, `json`, `diff`, `onUpdate` | **4.95 kB** (`{ store }`); full main **6.70 kB** | [API](https://jods.run/api-reference) |
| `jods/batch` | `batch`, `beginBatch`, `commitBatch` | **1.73 kB** | [Batch](https://jods.run/batch) |
| `jods/i18n` | `i18n` | **624 B** | [Localization](https://jods.run/i18n) |
| `jods/element` | `JodsElement`, `define` | **1.99 kB** | [Web Components](https://jods.run/guides/web-components) |
| `jods/html` | `html` | **3.10 kB** | [Web Components](https://jods.run/guides/web-components) |
| `jods/h` | `h` | **988 B** | [Web Components](https://jods.run/guides/web-components) |
| `jods/list` | `reconcileList` | **554 B** | [Web Components](https://jods.run/guides/web-components#lists-and-inputs) |
| `jods/history` | `history` | **3.36 kB** | [Time-travel](https://jods.run/time-travel-debugging) |
| `jods/persist` | `persist` | **4.50 kB** | [Persistence](https://jods.run/state-persistence) |
| `jods/persist/local` | `persist` (lean `localStorage`) | **747 B** | [Persistence](https://jods.run/state-persistence) |
| `jods/persist/session` | `persist` (lean `sessionStorage`) | **747 B** | [Persistence](https://jods.run/state-persistence) |
| `jods/persist/indexeddb` | `persist` (lean IndexedDB, `Promise<() => void>`) | **1.10 kB** | [Persistence](https://jods.run/state-persistence) |
| `jods/persist/adapters` | IndexedDB / fallback / API adapters | **1.52 kB** | [Storage adapters](https://jods.run/storage-adapters) |
| `jods/sync` | `sync` | **5.28 kB** | [Sync](https://jods.run/sync/api-reference) |
| `jods/stream` | `stream` | **3.28 kB** | [Streaming](https://jods.run/streaming) |
| `jods/zod` | `j`, `jod` (peer: `zod`) | **100 B** | [Zod](https://jods.run/zod-integration) |
| `jods/react` | `useJods` (peers excluded) | **10.20 kB** | [Frameworks](https://jods.run/guides/framework-integrations) |
| `jods/preact` | `useJods` (peers excluded) | **9.92 kB** | [Frameworks](https://jods.run/guides/framework-integrations) |
| `jods/react-router` | `defineStore`, `useJods` | **12.95 kB** | [React Router](https://jods.run/react-router) |
| `jods/remix` | `defineStore`, `useJods` | **12.93 kB** | [Remix](https://jods.run/remix) |

## 🔌 Integrations

**React / Preact** - `useJods` from `jods/react` or `jods/preact`. Tested against React 19 and Preact 11; peers remain `react >=16.8` and `preact >=10`. [Guide](https://jods.run/guides/framework-integrations)

```jsx
import { store, computed } from "jods";
import { useJods } from "jods/react"; // or "jods/preact"

const user = store({ firstName: "Pip", lastName: "Hazel" });
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

function Profile() {
  const state = useJods(user);
  return <p>{state.fullName}</p>;
}
```

**Remix / React Router** - loaders, forms, hydration, and optimistic updates via `jods/remix` or `jods/react-router`. [Remix](https://jods.run/remix) · [React Router](https://jods.run/react-router)

**Zod** - `j` / `jod` aliases from `jods/zod` (install `zod` separately). [Zod integration](https://jods.run/zod-integration)

Lean browser persistence without the full adapter stack:

```js
import { store } from "jods";
import { persist } from "jods/persist/local"; // or "jods/persist/session"; "jods/persist/indexeddb" is async

const settings = store({ theme: "dark" });
persist(settings, "app-settings"); // SSR-safe; no-op when storage is unavailable
```

## 📊 Comparison

| Feature | jods | [Zustand](https://github.com/pmndrs/zustand) | [Preact Signals](https://preactjs.com/guide/v10/signals/) |
| --- | --- | --- | --- |
| Framework dependency | None | Vanilla JS + React bindings | Preact-first |
| State access | Proxied object (`store.foo`) | Hook / `getState()` | Signal `.value` or JSX unwrap |
| Updates | Direct mutation (`store.foo = x`) | `set()` | `signal.value = x` |
| Computed values | ✅ `computed()` | Selectors | ✅ `computed()` |
| Built-in JSON | ✅ `json()` | Manual | Manual |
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
  - [Time-travel debugging](https://jods.run/time-travel-debugging)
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
