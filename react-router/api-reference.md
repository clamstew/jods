# React Router API Reference

> Everything here comes from `jods/react-router`. `jods/remix` has the same functions, with [two differences](https://jods.run/remix/api-reference.md#differences).

## `defineStore(config)`

| Field | What it is |
| --- | --- |
| `name` | A name that no other store has |
| `defaults` | The start values |
| `schema` | A [Zod](https://jods.run/zod-integration.md) schema, or any object with `parse()`. Needed when you have handlers |
| `loader` | `({ request }) => state` |
| `handlers` | `({ current, form, request }) => state`, one for each form |

You get the same object back, with `loader` and `action` ready to export from a route, and for the browser `store`, `getState()` and `setState(part)`.

`action` finds the handler by the hidden field `_jods_handler`, checks what it returns with `schema`, and answers `{ [name]: state }`. To go to another page, throw a `redirect()` in the handler. See also [State on the server](https://jods.run/react-router.md#state-on-the-server).

Put `loader` and `handlers` into a [`.server` file](https://jods.run/react-router.md#quick-start). With an import from `db.server` in the file of the store, the app does not build.

## `withJods(stores, loaderFn?)`

A loader for several stores, with your own data next to them:

```ts
export const loader = withJods([user, cart], async ({ request }) => ({
  locale: getLocale(request),
}));
// { locale: "en", __jods: { user: {…}, cart: {…} } }
```

Each store's loader gets only `{ request }`, not `params` and not the data of the other stores.

## `rehydrateClient(snapshot, stores)`

Puts loader data into the stores of the browser. See [where to call it](https://jods.run/react-router.md#hydration).

## `useJods(store, handlers?)`

Returns `{ stores, actions, loaderData }`.

| | One store | Several stores |
| --- | --- | --- |
| Call | `useJods(user, ["rename"])` | `useJods([user, todos], { user: ["rename"], todos: ["add"] })` |
| Read | `stores.name` | `stores.user.name` |
| Form | `<actions.rename.Form>` | `<actions.user.rename.Form>` |

Each action also has the `fetcher`, so `actions.rename.fetcher.state !== "idle"` means that the form is being sent. `loaderData` is what the loader of this route returned.

`useJodsStore(store)` gives only the state, and `useJodsForm(store, handler)` only `{ Form, fetcher }`.

## While a form is sent

- `useJodsFetchers("user.rename")` returns `{ isSubmitting, isComplete, count, fetchers }` for that handler, from any component.
- `useOptimisticUpdate(store, handler, (current) => part)` returns the state with `part` in it while the form is being sent.
- `useJodsTransition(id?)` follows normal page navigation. It does not see the forms from `useJods()`, because those do not navigate.

## Saving

- `createCookieStorage({ cookie, request, limits? })`: see [Save in a cookie](https://jods.run/remix/api-reference.md#cookie-storage)
- `createPersistedStore({ initialState, key?, storage? })`: `getState(request)` and `persistState(response, state)`, with your own code for reading and writing
- `useClientPersist(storage, store, options?)`: like [`usePersist`](https://jods.run/state-persistence.md#framework-integration)

## The rest

`getJodsSnapshot(stores)` returns the state of several stores, in the browser only. `store`, `computed`, `json`, `diff` and the persist functions are exported here too. Prefer to import them from `jods` and `jods/persist`.
