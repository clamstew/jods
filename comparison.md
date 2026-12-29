# Comparison

> How jods compares with other state libraries, and when to pick another one

# 🧠 Comparison

jods is a store for the browser: you change a plain object, and whatever reads it updates. It also has components, undo, saving and sync, each as its own import.

## Which one fits? {#which}

| You want | A good choice |
| --- | --- |
| To change plain objects, with or without a framework | jods, Valtio or MobX |
| Web Components with state, undo and saving from one library | jods |
| A very small store for React | Zustand or Jotai |
| The fastest single values | Preact Signals |
| One strict path for every change, and a large ecosystem | Redux Toolkit |
| Steps and rules, such as a checkout with many states | XState |
| Many people typing in the same text or list | [Yjs](https://yjs.dev) or [Automerge](https://automerge.org) |
| Pages drawn on a server | Your framework, such as React Router. jods can hold the state in the browser |

jods is young, and it is not the smallest. See [the sizes](https://jods.run/benchmarks.md#size) and [the speed](https://jods.run/benchmarks.md) side by side.

## The closest ones {#closest}

### Valtio

[Valtio](https://github.com/pmndrs/valtio) also lets you change a plain object, nested values too. In React, `useSnapshot()` and `useJods()` both render a component only when something it read has changed. In Preact, `useJods()` still renders on every change to the store.

Valtio is smaller. jods adds components, undo, saving and sync, and [in our tests](https://jods.run/benchmarks.md#store) it is faster at copying the state and at computed values, and slower at changes deep inside and with many subscribers.

### MobX

[MobX](https://github.com/mobxjs/mobx) follows what each reader uses, like jods. It has many years of use, and more to learn, such as actions and how to mark a class as observable. In jods you need `store()`, and `computed()` for values that follow.

### Preact Signals

[Preact Signals](https://github.com/preactjs/signals) hold one value each, which you read and write through `.value`. That is very fast. With jods, you write `cart.items[0].quantity++` on a normal object, and it finds the readers.

### Zustand

[Zustand](https://github.com/pmndrs/zustand) is tiny and also works without React. You replace state with `set()`, copying what changed, and pick values with selectors. It has middleware for saving, and for time travel in the Redux DevTools. In jods you change the object itself, and there is an import for undo buttons in your app.

### Lit

[Lit](https://lit.dev) is for components, like `jods/element` with `jods/html`, and the templates look alike. Lit is smaller, can mirror properties to attributes, and has an experimental package for rendering on a server. In Lit you name each property that triggers a render, and bring your own store for shared state. In jods, components follow any store they read. You can also [use a jods store in Lit](https://jods.run/guides/web-components-reference.md#lit).

## Others

| Library | How it works | Compared with jods |
| --- | --- | --- |
| [Redux Toolkit](https://github.com/reduxjs/redux-toolkit) | Actions and reducers, with Immer. This is the usual way to use [Redux](https://redux.js.org) today | More steps for each change, and a clear log of them. jods has no actions |
| [Jotai](https://github.com/pmndrs/jotai) | Small atoms that you combine, mainly for React | jods keeps related values in one object |
| [Recoil](https://github.com/facebookexperimental/Recoil) | Atoms and selectors for React | Its repository is archived. Do not start a new app with it |
| [React `useState`](https://react.dev) | State inside one component | Enough for one component. Use a store when several share the state |
| [Svelte](https://svelte.dev) | Reactive values built into the framework | In a Svelte app, start with what Svelte has |
| [Hookstate](https://github.com/avkonst/hookstate) | `useState`, extended to shared and nested state | For React only |
| [Effector](https://github.com/effector/effector) | Events, stores and effects that you connect | More ideas to learn, and good for complex flows |
| [XState](https://github.com/statelyai/xstate) | State machines and actors | Solves another problem. You can use both |
| [Relay](https://github.com/facebook/relay) | Data from a GraphQL server | For server data. jods is for the state in the page |
| [RxJS](https://github.com/ReactiveX/rxjs) | Streams of events, with many operators | Not a store. [`jods/stream`](https://jods.run/streaming.md) only puts events into one |

## Without a library

For one small widget, the browser alone is smaller and faster. We [wrote the same components both ways](https://jods.run/guides/web-components.md#by-hand), with the numbers.

Is something here wrong or unfair? [Tell us](https://github.com/clamstew/jods/issues).
