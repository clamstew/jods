---
sidebar_position: 5
title: API Reference
description: Every function of jods/remix
---

# 📚 API Reference: jods/remix

New here? Start with the [overview](/remix).

## `defineStore(options)` {#definestoreoptions}

| Option | What it is |
| --- | --- |
| `name` | A name that no other store has |
| `defaults` | The start values |
| `schema` | A [Zod](/zod-integration) schema, or any object with `parse()`. Needed when you have handlers |
| `loader` | `({ request }) => state` |
| `handlers` | `({ current, form, request }) => state`, one for each form |

You get back an object with:

- `loader` and `action`, to export from a route
- `store`, `getState()` and `setState(part)`, for the browser only

`action` finds the handler by the hidden field `_jods_handler`, checks what it returns with `schema`, and answers `{ [name]: state }`.

Put `loader` and `handlers` into a [`.server` file](/remix#define). With an import from `db.server` in the file of the store, the app does not build.

## State on the server {#state-on-the-server}

A server handles many users in one process, so a store kept in a module would mix up their data. On the server, `defineStore()` therefore never uses its shared store:

- `loader` and `action` work on a new copy of `defaults` for each call. `action` runs the store's `loader` first, so `current` in a handler is the state of the user who sent the form.
- `useJods()`, `useJodsStore()` and `useOptimisticUpdate()` render the loader data of the current request, or `defaults` if no loader returned that store. Export the store's loader, or `withJods([...])`, from the [root route](/remix#hydration).
- `store.store`, `getState()`, `setState()`, `getJodsSnapshot()` and `rehydrateClient()` throw an error. In loaders and actions, use the value that `loader` or `action` returns.
- `createPersistedStore().getState(request)` returns a new store for each call. Pass that one to `persistState()`, because the exported `store` throws too.

A route can add other data to the result of a store's loader: `{ ...(await user.loader(args)), posts }`. Keep the whole result. Its `"__jods:user"` key marks the `user` data as the state of that store, so the page never takes other loader data called `user` for it. `withJods()` data does not need this key.

The server renders these keys as they are. Never return an object whose top-level keys come from someone else, such as a stored document, as loader data by itself. Put it under a name of your own: `{ document }`. If you write `__jods` yourself, include every field of the store, because missing ones are not filled in from `defaults`.

State that only an action has set is gone after the request. Save it in the handler, for example in a database, session or cookie, and read it back in `loader`.

"On the server" means that there is no global `document`. If your server defines one, for example with jsdom, the shared store is used and this protection is off. Unit tests that use `store.store` or `getState()` need a DOM test environment. Class instances in `defaults` are not copied, and a plain `store()` that you create in a module is still shared by all requests.

## `withJods(stores, loaderFn?)` {#withjodsstores-loaderfn}

A loader for several stores, with your own data next to them:

```ts
export const loader = withJods([user, cart], async ({ request }) => ({
  flash: await getFlash(request),
}));
// { flash: "Saved", __jods: { user: {…}, cart: {…} } }
```

## `rehydrateClient(snapshot, stores)` {#rehydrateclientjodssnapshot-stores}

Puts loader data into the stores of the browser. Every app needs it, in `entry.client.tsx` and in the root route. [The overview](/remix#hydration) has both.

## `useJods(store, handlers?)` {#usejods}

State, forms and loader data in one hook. It has [its own page](/remix/useJods).

## `useJodsStore(store)` {#usejodsstorestore}

Returns only the state, for reading. The component renders again when the store of the browser changes.

```tsx
const { name, email } = useJodsStore<User>(user);
```

## `useJodsForm(store, handler)` {#usejodsformstore-handlername}

Returns `{ Form, fetcher }`. `Form` sends its fields to that handler, and `fetcher` is Remix's own [`useFetcher`](https://remix.run/docs/en/main/hooks/use-fetcher) object.

```tsx
const { Form, fetcher } = useJodsForm(user, "updateProfile");
const saving = fetcher.state !== "idle";
```

## `useJodsFetchers(actionId)` {#usejodsfetchersactionid}

Tells any component whether a form is being sent: `{ isSubmitting, isComplete, count, fetchers }`. The id is the store's name and the handler.

**In Remix, the form needs one more field,** or nothing is found:

```tsx
const { isSubmitting } = useJodsFetchers("cart.addItem");

<Form>
  <input type="hidden" name="__jods_action" value="cart.addItem" />
  <button disabled={isSubmitting}>Add</button>
</Form>;
```

In the component that has the form, `fetcher.state` is simpler.

## `useOptimisticUpdate(store, handler, update)` {#useoptimisticupdatestore-actionname-optimisticdatafn}

Returns the state with your change in it while the form is being sent, and then the normal state. In Remix, the form needs the same `__jods_action` field.

```tsx
const { items } = useOptimisticUpdate(cart, "addItem", current => ({
  items: [...current.items, newItem],
}));
```

## `useJodsTransition(actionId?)` {#usejodstransitionactionid}

Returns `{ isSubmitting, isPending, formData }` for normal page navigation. It does not see the forms from `useJods()` and `useJodsForm()`, because those do not navigate.

## Save in a cookie {#cookie-storage}

`createCookieStorage` reads a cookie from the request. After `setItem()`, put it on the response with `commitToHeaders()`:

```ts
import { createCookie, json, redirect } from "@remix-run/node";
import { createCookieStorage } from "jods/remix";

const cookie = createCookie("prefs", { maxAge: 60 * 60 * 24 * 7 });

export async function loader({ request }) {
  const saved = await createCookieStorage({ cookie, request }).getItem("prefs");
  return json({ prefs: saved ? JSON.parse(saved) : { theme: "light" } });
}

export async function action({ request }) {
  const form = await request.formData();
  const storage = createCookieStorage({ cookie, request });
  await storage.setItem("prefs", JSON.stringify({ theme: form.get("theme") }));

  const headers = new Headers();
  await storage.commitToHeaders(headers);
  return redirect("/settings", { headers });
}
```

Each key is stored separately in the cookie. Use the same key to read and to write. A cookie saved before keys were stored is still read for any key. A browser keeps about 4 kB.

## Other functions

- `createPersistedStore({ initialState, key?, storage? })` gives you `getState(request)` and `persistState(response, state)`, with your own code for reading and writing.
- `useClientPersist(storage, store, options?)` is like [`usePersist`](/state-persistence#framework-integration).
- `getJodsSnapshot(stores)` returns the state of several stores by name, in the browser only.
- `connectActionToJods(store, action)` runs your action and returns its result. It does not update the store in 4.5, so move the code into a handler instead.

`store`, `computed`, `json`, `diff` and the persist functions are exported here too. Prefer to import them from `jods` and `jods/persist`.

## Differences from React Router {#differences}

`jods/react-router` has the same functions, and:

- it sets the `__jods_action` field for you
- cookies come from `react-router`, not from `@remix-run/node`
