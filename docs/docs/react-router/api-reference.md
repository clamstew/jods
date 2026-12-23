---
sidebar_position: 2
---

# React Router API Reference

All exports are available from `jods/react-router`.

## `defineStore(config)`

Creates a named store with schema validation, optional handlers, and Remix/RR-style `loader` / `action` methods.

```ts
const user = defineStore({
  name: "user",
  schema: j.object({ name: j.string() }),
  defaults: { name: "" },
  handlers: {
    rename({ current, form }) {
      return { ...current, name: String(form.get("name") || "") };
    },
  },
  async loader({ request }) {
    return { name: "Ada" };
  },
});

export const loader = user.loader;
export const action = user.action;
```

`action` reads `_jods_handler` from `FormData`, runs the named handler, validates with `schema.parse`, and returns `{ [name]: json(store) }`. On the server each call has its own state: see [State on the server](./index.md#state-on-the-server).

## `withJods(stores, loaderFn?)`

Higher-order loader that runs each store’s `loader`, then merges user loader data with `__jods`:

```ts
export const loader = withJods([user, cart], async ({ request }) => {
  return { locale: "en" };
});
// => { locale: "en", __jods: { user: {...}, cart: {...} } }
```

## `rehydrateClient(snapshot, stores)`

Applies `__jods` snapshot data onto client `defineStore` wrappers via `Object.assign(store.store, snap)`.

## `useJods(storeOrStores, handlers?)`

Returns `{ stores, actions, loaderData }`.

- Single store: `stores` is the reactive state + store methods; `actions[handler]` is `{ fetcher, Form }` from `useJodsForm`.
- Multiple stores: pass a handler map `{ [storeName]: string[] }`.

## Forms and pending UI

- `useJodsForm(store, handler)` - fetcher `Form` with `_jods_handler` and `__jods_action` (`${store.name}.${handler}`).
- `useJodsFetchers(actionId)` - filters `useFetchers()` by `__jods_action`.
- `useJodsTransition(actionId?)` - filters `useNavigation()` the same way.
- `useOptimisticUpdate(store, actionName, optimisticData)` - optimistic state while matching fetchers submit.

## Persistence

- `createCookieStorage({ cookie, request, limits? })` - `PersistStorage` backed by a React Router `Cookie` (`createCookie` from `react-router`).
- `createPersistedStore(options)` - request/response helpers around a jods store. On the server, `getState(request)` returns a new store for each call.
- `useClientPersist(storage, store, options?)` - browser-only persist hook (SSR-safe).

## Core re-exports

`store`, `computed`, `json`, `diff`, persist helpers, and `j` / `jod` are re-exported for convenience. Prefer importing core APIs from `jods` / `jods/zod` when you want maximum tree-shaking of unused framework code.
