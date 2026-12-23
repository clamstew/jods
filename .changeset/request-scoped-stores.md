---
"jods": major
---

Fix: `jods/remix` and `jods/react-router` no longer share one user's state with another on the server.

`defineStore()` and `createPersistedStore()` kept one store per module, so requests that overlapped on the same server could read each other's data. On the server (where there is no global `document`), every loader and action call now has its own state, and `useJods()`, `useJodsStore()` and `useOptimisticUpdate()` render the loader data of the current request. In the browser, only one thing changes: `useJodsStore()` no longer adds a `_reactContext` key to the store.

**Breaking, on the server only:**

- Using the shared store throws an error: `store.store`, `getState()`, `setState()`, `getJodsSnapshot()`, `rehydrateClient()`, and the `store` from `createPersistedStore()`. This includes code that runs when a module loads, such as `onUpdate(user.store, …)`. Use the value that the loader or action returns.
- `action` runs the store's `loader` before the handler, so `current` is the state of the user who sent the form.
- State set by an action does not stay in memory for later requests. Save it in the handler and read it in `loader`.
- A page only renders store data that a loader on that page returned, from the store's `loader` or `withJods()`. Otherwise it renders `defaults`.
- The result of a store's `loader` has an extra `"__jods:<name>"` key, which marks the data as that store's state. A route that adds other data must keep the whole result, as in `{ ...(await user.loader(args)), posts }`. `withJods()` data has no extra key.
- `createPersistedStore().getState(request)` returns a new store for each call. Pass that store to `persistState()`.
- Unit tests that use these stores without a DOM environment get the server behavior.
