---
title: Comparison
description: How jods compares to other state management and reactivity libraries
---

# 🧠 State Management Library Comparison

This document compares jods to a range of state management and reactivity libraries in the React and broader JS ecosystem. Each entry includes a brief description, links to its GitHub repo, official docs, and npm package, and an analysis of how it aligns or diverges from jods’s goals:

- 🪄 Declarative, portable reactive stores
- 🧵 Proxy-driven fine-grained reactivity (proxies + signals)
- 🧱 Framework-agnostic core that can power React, Preact, Remix, or web components
- 🌐 SSR-friendly JSON snapshots and hydration support
- 📡 Streaming and sync primitives for real-world data flows
- 🛠️ Developer ergonomics & DX

jods’s core surface area today includes `store`, `computed`, `json`, `diff`, signals-based fine-grained updates, plus optional `jods/batch`, `jods/history` for time-travel debugging, and transport helpers like `jods/stream` (and `sync` / `persist` where you need them).

---

## 🟥 Redux

- GitHub: [reduxjs/redux](https://github.com/reduxjs/redux)
- Docs: [redux.js.org](https://redux.js.org)
- npm: [redux](https://www.npmjs.com/package/redux)

**Description:** Predictable state container for JavaScript apps. One global store, updates via actions and reducers. Popular, powerful, boilerplate-heavy. 💼

**Competitive Analysis:**  
Redux is battle-tested and SSR-capable, but it’s not reactive (no proxies), has no built-in form integration, and requires lots of manual glue. jods aims to do more with less: mutable proxy stores, built-in `json()` / `diff()` / `computed()`, and less ceremony.

---

## 🧰 Redux Toolkit

- GitHub: [reduxjs/redux-toolkit](https://github.com/reduxjs/redux-toolkit)
- Docs: [redux-toolkit.js.org](https://redux-toolkit.js.org)
- npm: [@reduxjs/toolkit](https://www.npmjs.com/package/@reduxjs/toolkit)

**Description:** The official, recommended way to use Redux. Comes with `createSlice`, Immer, thunks, and more. 🚀

**Competitive Analysis:**  
Better DX than vanilla Redux, but still not proxy-reactive or signal-driven. State is plain data, and you change it in reducers. jods lets you change the store from anywhere, and has `diff()`.

---

## 🚦 Relay

- GitHub: [facebook/relay](https://github.com/facebook/relay)
- Docs: [relay.dev](https://relay.dev)
- npm: [react-relay](https://www.npmjs.com/package/react-relay)

**Description:** GraphQL-first data layer for React. Declarative, cache-heavy, and tightly coupled to GraphQL. 🧬

**Competitive Analysis:**  
Relay is awesome for GraphQL, but doesn’t handle general local state, form sync, or non-GraphQL loaders/actions. jods is more general-purpose: a reactive store you can wire into whatever data layer you already have.

---

## 🦋 Zustand

- GitHub: [pmndrs/zustand](https://github.com/pmndrs/zustand)
- Docs: [Getting Started](https://docs.pmnd.rs/zustand/getting-started/introduction)
- npm: [zustand](https://www.npmjs.com/package/zustand)

**Description:** Minimal bearbones global state using hooks. Dead simple, no boilerplate. 🪶

**Competitive Analysis:**  
Great DX, efficient re-renders, and it also works without React. `getState()` gives plain data, and the `devtools` middleware adds time travel through the Redux DevTools extension. Not included: diffing, undo inside your app, and streaming. jods has those, and is bigger.

---

## 🔮 MobX

- GitHub: [mobxjs/mobx](https://github.com/mobxjs/mobx)
- Docs: [mobx.js.org](https://mobx.js.org)
- npm: [mobx](https://www.npmjs.com/package/mobx)

**Description:** Reactive state via observables and computed values. Transparent reactivity. 🧼

**Competitive Analysis:**  
Proxy-based like jods but heavier and more “magical.” jods keeps a smaller API (`store`, `computed`, `json`, `diff`, plus optional `jods/batch`) and pairs proxies with an explicit signals runtime for fine-grained updates.

---

## 🎭 XState

- GitHub: [statelyai/xstate](https://github.com/statelyai/xstate)
- Docs: [xstate.js.org/docs](https://xstate.js.org/docs)
- npm: [xstate](https://www.npmjs.com/package/xstate)

**Description:** Event-driven state machines and actors. Great for workflows and long-running logic. 🎬

**Competitive Analysis:**  
Solves a different problem. No general-purpose mutable store, no proxy reactivity, no JSON/diff/history story like jods. Still cool tho.

---

## ⚛️ React Hooks (`useState` / `useReducer`)

- GitHub: [facebook/react](https://github.com/facebook/react)
- Docs: [react.dev](https://react.dev)
- npm: [react](https://www.npmjs.com/package/react)

**Description:** The OG. Local state in function components. Sometimes context is sprinkled on top. 🧂

**Competitive Analysis:**  
Fine for local needs, but doesn’t scale to shared, reactive, serializable app state. Too DIY for the kinds of problems jods solves with `store` + `json` + subscriptions.

---

## 🧩 Preact Signals

- GitHub: [preactjs/signals](https://github.com/preactjs/signals)
- Docs: [Guide](https://preactjs.com/guide/v10/signals/)
- npm: [@preact/signals](https://www.npmjs.com/package/@preact/signals)

**Description:** Fine-grained UI reactivity using `.value`. Surprisingly powerful. ⚡

**Competitive Analysis:**  
Closest in spirit to jods’s signals layer, but UI-oriented and `.value` is clunky for object graphs. jods wraps proxies around signals so you mutate plain objects, then layer React/Preact hooks or web components on top.

---

## 🔥 Svelte Stores / Runes

- GitHub: [sveltejs/svelte](https://github.com/sveltejs/svelte)
- Docs: [Reactive Statements](https://svelte.dev/docs/svelte/stores)
- npm: [svelte](https://www.npmjs.com/package/svelte)

**Description:** Compiler-powered reactivity. No virtual DOM. `store.subscribe()` or `$:` just works. 🧙

**Competitive Analysis:**  
Amazing inside Svelte, not portable. jods brings similar ergonomics to plain JS (and frameworks that sit on top of it) without switching ecosystems.

---

## 🌌 Recoil

- GitHub: [facebookexperimental/Recoil](https://github.com/facebookexperimental/Recoil)
- Docs: [recoiljs.org](https://recoiljs.org)
- npm: [recoil](https://www.npmjs.com/package/recoil)

**Description:** Atoms and selectors for scoped global state. Good DX, good for React. 🌱

**Competitive Analysis:**  
Client-only. Not reactive under the hood (no proxies/signals). jods is broader: signals + proxies, snapshots, diffing, history, and streaming.

---

## 🧪 Jotai

- GitHub: [pmndrs/jotai](https://github.com/pmndrs/jotai)
- Docs: [jotai.org](https://jotai.org)
- npm: [jotai](https://www.npmjs.com/package/jotai)

**Description:** Tiny atomic state for React. Hooks + atoms = happiness. 🧬

**Competitive Analysis:**  
Elegant, simple, React-friendly, but still centered on React atoms. jods is framework-agnostic at the core and adds `json()`, `diff()`, `jods/batch`, `jods/history`, and `jods/stream`.

---

## 🧭 Effector

- GitHub: [effector/effector](https://github.com/effector/effector)
- Docs: [effector.dev](https://effector.dev)
- npm: [effector](https://www.npmjs.com/package/effector)

**Description:** Reactive FP state system using events and stores. Great for complex business logic. 🧠

**Competitive Analysis:**  
Compositional and powerful, but heavier mental model (events, effects, stores). Not as beginner-friendly as jods’s “mutate the object” API.

---

## 👁️‍🗨️ Valtio

- GitHub: [pmndrs/valtio](https://github.com/pmndrs/valtio)
- Docs: [valtio.dev](https://valtio.dev)
- npm: [valtio](https://www.npmjs.com/package/valtio)

**Description:** Reactive state via proxies + `useSnapshot`. Auto-tracking and minimal API. 🪞

**Competitive Analysis:**  
Closest to jods under the hood at first glance: both use proxies and mutable-looking APIs. The architectures diverge in an important way:

Valtio built proxies **without** an internal signal system. It hooks a Proxy layer into React’s traditional re-render model using **snapshotting** (`useSnapshot` / `useSyncExternalStore`). On each mutation, Valtio walks the tree to produce a new immutable snapshot via structural sharing, then React re-renders when the properties you read changed. That works well, but it means every tweak can allocate intermediate snapshot objects, especially costly for deeply nested or rapidly updating trees.

jods pairs **proxies with signals**: a mutation notifies subscribers through a fine-grained reactive runtime instead of regenerating a full immutable snapshot on every change. You still get `json()` when you *want* a snapshot (serialization, SSR, debugging), plus `diff()`, `jods/batch`, `jods/history`, and `jods/stream` for transport. In short: Valtio is a clever immutability translator for React; jods aims to be a true reactive runtime you can hang React hooks, Preact, Remix integrations, or web components on top of.

Provider/ref lifetime note (from the [Valtio discussion in #47](https://github.com/clamstew/jods/issues/47)): if Valtio state lives in a React ref under a provider, it survives child unmounts but is destroyed when that provider unmounts. True global persistence still means declaring the proxy outside the tree. jods stores are plain module-level (or otherwise owned) objects by default, so lifetime isn’t tied to a React provider unless you choose that.

---

## 🧵 Hookstate

- GitHub: [avkonst/hookstate](https://github.com/avkonst/hookstate)
- Docs: [hookstate.js.org](https://hookstate.js.org)
- npm: [@hookstate/core](https://www.npmjs.com/package/@hookstate/core)

**Description:** Extended `useState` with reactivity, plugins, and global support. 🛠️

**Competitive Analysis:**  
Powerful React-local reactivity; plugin support is nice. But it’s React-centric. jods keeps the reactive core framework-agnostic and adds snapshots, diffing, history, and streaming as first-class pieces.

---

## 🔁 RxJS

- GitHub: [ReactiveX/rxjs](https://github.com/ReactiveX/rxjs)
- Docs: [rxjs.dev](https://rxjs.dev)
- npm: [rxjs](https://www.npmjs.com/package/rxjs)

**Description:** Observables for async and data streams. Power tool for events. 🧪

**Competitive Analysis:**  
Not a store. Not proxy reactive. Great for streams. jods overlaps only lightly via `jods/stream`, which injects external events into a mutable store. That is a narrower, store-first streaming story rather than a full observable toolkit.

---

## 🧠 Summary

jods lives in a sweet spot:

- Proxy reactivity backed by signals
- Declarative, mutable stores (`store`, `computed`, plus optional `jods/batch`)
- First-class snapshots and change tools (`json`, `diff`, `history`)
- Transport primitives (`jods/stream`, plus sync/persist)
- A small core you can drive from React, Preact, Remix, or [web components](./guides/web-components)

No other library combines all of these in quite the same way. Others do parts well. jods aims to do them together, intuitively.

✨ jods isn’t just another signals wrapper or store lib. It’s a tiny reactive runtime with JSON-native ergonomics, built so you can compose the UI layer (hooks, frameworks, or web components) on top without rewriting your state model.
