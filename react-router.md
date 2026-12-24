# React Router Integration

> `jods/react-router` wires jods stores into [React Router](https://reactrouter.com) framework-mode apps: loaders, actions, client hydration, and fetcher forms.

It mirrors the existing [`jods/remix`](https://jods.run/remix.md) API against the `react-router` package instead of `@remix-run/*`. **Remix support remains** (`jods/remix` is not removed or deprecated).

Related discussion: [#27](https://github.com/clamstew/jods/issues/27) (SPA / React Router vs Remix). A simplified one-call setup helper is tracked separately for Remix as [#28](https://github.com/clamstew/jods/issues/28) and is not part of this entry yet.

## Supported versions

Optional peer: **`react-router >= 7.0.0`**.

| Line | Status |
| --- | --- |
| React Router **7** (e.g. 7.18.x) | Supported - Remix "framework mode" lineage |
| React Router **8** (e.g. 8.5.x) | Supported - current latest; peers React >= 19.2.7 |

This package develops and tests against React Router 8. SPA-only React Router usage without loaders/actions can keep using `jods/react`; this entry targets loader/action + hydration flows.

## Installation

```bash
npm install jods react-router
# React Router 8 also needs a recent React 19:
npm install react react-dom
```

## Quick start

```tsx
// app/stores/todo.ts
import { defineStore } from "jods/react-router";
import { j } from "jods/zod";

export const todoStore = defineStore({
  name: "todos",
  schema: j.object({
    items: j.array(j.object({ id: j.string(), text: j.string() })),
  }),
  defaults: { items: [] },
  handlers: {
    addTodo({ current, form }) {
      return {
        items: [
          ...current.items,
          { id: crypto.randomUUID(), text: String(form.get("text") || "") },
        ],
      };
    },
  },
  async loader() {
    // load from DB / cookies / etc.
    return { items: [] };
  },
});
```

```tsx
// app/routes/todos.tsx
import { withJods, useJods } from "jods/react-router";
import { todoStore } from "../stores/todo";

export const loader = withJods([todoStore]);
export const action = todoStore.action;

export default function TodosRoute() {
  const { stores, actions } = useJods(todoStore, "addTodo");

  return (
    <>
      <ul>
        {stores.items.map((item: { id: string; text: string }) => (
          <li key={item.id}>{item.text}</li>
        ))}
      </ul>
      <actions.addTodo.Form>
        <input name="text" />
        <button type="submit">Add</button>
      </actions.addTodo.Form>
    </>
  );
}
```

### Hydration

1. Root loader wraps stores with `withJods` so loader data includes `__jods`.
2. Root document serializes that snapshot (for example `window.__JODS_DATA__ = …`).
3. Client entry calls `rehydrateClient(window.__JODS_DATA__, [todoStore])` before hydrate.

```tsx
// app/entry.client.tsx
import { rehydrateClient } from "jods/react-router";
import { todoStore } from "./stores/todo";

rehydrateClient((window as any).__JODS_DATA__, [todoStore]);
```

## State on the server {#state-on-the-server}

A server handles many users in one process, so a store kept in a module would mix up their data. On the server, `defineStore()` therefore never uses its shared store:

- `loader` and `action` work on a new copy of `defaults` for each call. `action` runs the store's `loader` first, so `current` in a handler is the state of the user who sent the form.
- `useJods()`, `useJodsStore()` and `useOptimisticUpdate()` render the loader data of the current request, or `defaults` if no loader returned that store. Export the store's loader, or `withJods([...])`, from a route on the page.
- `store.store`, `getState()`, `setState()`, `getJodsSnapshot()` and `rehydrateClient()` throw an error. In loaders and actions, use the value that `loader` or `action` returns.
- `createPersistedStore().getState(request)` returns a new store for each call. Pass that one to `persistState()`, because the exported `store` throws too.

A route can add other data to the result of a store's loader: `{ ...(await user.loader(args)), posts }`. Keep the whole result. Its `"__jods:user"` key marks the `user` data as the state of that store, so the page never takes other loader data called `user` for it. `withJods()` data does not need this key.

The server renders these keys as they are. Never return an object whose top-level keys come from someone else, such as a stored document, as loader data by itself. Put it under a name of your own: `{ document }`. If you write `__jods` yourself, include every field of the store, because missing ones are not filled in from `defaults`.

State that only an action has set is gone after the request. Save it in the handler, for example in a database, session or cookie, and read it back in `loader`.

"On the server" means that there is no global `document`. If your server defines one, for example with jsdom, the shared store is used and this protection is off. Unit tests that use `store.store` or `getState()` need a DOM test environment. Class instances in `defaults` are not copied, and a plain `store()` that you create in a module is still shared by all requests.

## API overview

| Export | Role |
| --- | --- |
| `defineStore` | Named store + Zod-like schema + handlers + `loader` / `action` |
| `withJods` | Loader HOF that merges `{ __jods: … }` into loader data |
| `getJodsSnapshot` | Snapshot map from an array of defineStore wrappers (browser only) |
| `rehydrateClient` | Apply server snapshot onto client stores |
| `useJods` | Reactive state + action forms + loader data |
| `useJodsStore` / `useJodsForm` | Lower-level hooks |
| `useJodsFetchers` / `useJodsTransition` / `useOptimisticUpdate` | Pending UI |
| `createCookieStorage` / `createPersistedStore` / `useClientPersist` | Persistence helpers |
| `j` / `jod`, `store`, `computed`, `json`, `diff` | Convenience re-exports |

Form submissions set `_jods_handler` (for `defineStore.action`) and `__jods_action` (for fetcher/transition helpers).

See [API Reference](https://jods.run/react-router/api-reference.md) for signatures and hydration details.

## Remix vs React Router

| Concern | `jods/remix` | `jods/react-router` |
| --- | --- | --- |
| Package peer | `@remix-run/react` | `react-router` |
| Cookie types | `@remix-run/node` | `react-router` (`createCookie`) |
| API shape | Same conceptual surface | Same conceptual surface |
| Status | Kept and maintained | New optional entry |

Pick **one** integration per app. Remix apps that already use `jods/remix` should keep it; new React Router framework apps should use `jods/react-router`.
