# 🐿️ 🦆 Introduction to jods

> > Set it and forget it!

```js
state.framework.is = "awesome";
```

**jods (JavaScript Object Dynamics System)** is a fun, intuitive reactive state library that makes JavaScript objects come alive. Build lightweight stores that respond to changes, compute derived values, and keep your application state in sync.

## 🤔 What is jods?

jods is a tiny state management library designed to be simple, flexible, and powerful. It's perfect for:

- 🔄 Syncing app state
- 🚀 Powering APIs
- 🎨 Building reactive UIs without heavy frameworks

## ✨ Key Features

- ☁️ Zero dependencies
- 🧠 Computed values are built-in
- ⚡ Works with React/Preact via useSyncExternalStore
- 🧱 Optional `jods/element` for plain Web Components, including reactive `static props` and zero-config store auto-tracking
- 🧷 Prefer `jods/html` for familiar Lit-style markup. Swap to `jods/h` for a smaller bundle. Keyed lists use optional `jods/list`. Exact sizes: [Bundle Size](https://jods.run/bundle-size.md) and [When to use which](https://jods.run/guides/web-components.md#when-to-use-which).
- 📷 Built-in deep cloning with json()
- 🧬 Minimal API, no boilerplate actions or reducers
- 🧪 Diff detection baked in
- 🧩 Framework agnostic, but integrates well with React/Preact/Remix

Optional subpaths keep unused features out of your bundle: `jods/history`, `jods/persist`, `jods/persist/local`, `jods/persist/session`, `jods/persist/indexeddb`, `jods/batch`, `jods/i18n`, `jods/element`, `jods/h`, `jods/html`, `jods/list`, and more.

## 📦 Installation

```bash
npm install jods
```

## 🌱 Basic Usage

```js
import { store, json, onUpdate, computed } from "jods";

const user = store({
  firstName: "Pip",
  lastName: "Hazel",
  mood: "curious",
});

// Subscribe to changes
onUpdate(user, (newUserState) => {
  console.log("User state updated:", json(newUserState));
});

// Mutate existing fields
user.firstName = "Pip Hazel";
user.mood = "sneaky";

// Add new computed field
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

console.log(json(user));
// { firstName: "Pip Hazel", lastName: "Hazel", mood: "sneaky", fullName: "Pip Hazel Hazel" }
```

## 🌟 Why Choose jods?

Plain objects, reactive updates, and an optional thin path for Web Components. No actions, no reducers, no required hooks.

## 🎓 Tutorials

- [⚡ Quickstart - Acorn Counter (5-10 min)](https://jods.run/tutorials/quickstart.md)
- [🧠 Build an LLM Chat Portal (~30 min)](https://jods.run/tutorials/llm-portal.md)

Ready to learn more? Let's explore jods in depth. 🚀 🐿️ 🦆
