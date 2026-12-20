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
- 🧱 Optional `jods/element` (**1.71 kB** gzip) for plain Web Components, including reactive `static props` and zero-config store auto-tracking
- 🧷 Prefer `jods/html` (**2.93 kB** gzip standalone, **4.40 kB** with `jods/element`, **0 B** when unused) for familiar Lit-style markup. Swap to `jods/h` (**401 B** standalone, **1.91 kB** with `jods/element`) for a smaller bundle. Keyed lists use optional `jods/list` (**522 B** gzip).
- 📷 Built-in deep cloning with json()
- 🧬 Minimal API, no boilerplate actions or reducers
- 🧪 Diff detection baked in
- 🧩 Framework agnostic, but integrates well with React/Preact/Remix

Optional subpaths keep unused features out of your bundle: `jods/history`, `jods/persist`, `jods/persist/local`, `jods/persist/session`, `jods/persist/indexeddb`, `jods/batch`, `jods/element`, `jods/h`, `jods/html`, `jods/list`, and more.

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

jods takes state management back to basics. It provides a simple, intuitive API that feels like working with regular JavaScript objects, while adding powerful reactive capabilities.

## 🎓 Tutorials

- [⚡ Quickstart - Acorn Counter (5-10 min)](https://jods.run/tutorials/quickstart.md)
- [🧠 Build an LLM Chat Portal (~30 min)](https://jods.run/tutorials/llm-portal.md)

Ready to learn more? Let's explore jods in depth. 🚀 🐿️ 🦆
