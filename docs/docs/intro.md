---
sidebar_position: 1
---

# 🐿️ 🦆 Introduction to jods

```js
state.framework.is = "awesome";
```

> Set it and forget it!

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
- 🧷 Prefer `jods/html` for familiar Lit-style markup. Swap to `jods/h` for a smaller bundle. Keyed lists use optional `jods/list`. Exact sizes: [Bundle Size](./bundle-size) and [When to use which](./guides/web-components#when-to-use-which).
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

- [⚡ Quickstart - Acorn Counter (5-10 min)](./tutorials/quickstart)
- [🧠 Build an LLM Chat Portal (~30 min)](./tutorials/llm-portal)

Ready to learn more? Let's explore jods in depth. 🚀 🐿️ 🦆
