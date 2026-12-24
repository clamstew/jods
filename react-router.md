# React Router

> `jods/react-router` is for [React Router](https://reactrouter.com) apps with loaders and actions. One definition holds a store's start values, its loader, its form handlers and the check of its data.

**Without loaders and actions,** use [`jods/react`](https://jods.run/guides/framework-integrations.md#react-integration). It is simpler.

```bash
npm install jods react-router zod
```

React Router 7 and 8 work. We test with 8. With version 6, the build stops and says that `useFetcher` is not exported.

## 1. Define the store {#quick-start}

Make two files: what both sides know, and what only the server does. In one file the app does not build, because the browser cannot import `db.server`.

```ts
// app/stores/todos.ts
import { defineStore } from "jods/react-router";
import { j } from "jods/zod";

const Todo = j.object({ id: j.string(), text: j.string() });

export const todoStore = defineStore({
  name: "todos",
  schema: j.object({ items: j.array(Todo) }),
  defaults: { items: [] as j.infer<typeof Todo>[] },
});
```

```ts
// app/stores/todos.server.ts
import { defineStore } from "jods/react-router";
import { getTodos, insertTodo } from "../db.server";
import { todoStore } from "./todos";

export const todoServer = defineStore({
  ...todoStore,
  loader: async ({ request }) => ({ items: await getTodos(request) }),
  handlers: {
    async addTodo({ current, form, request }) {
      const item = { id: crypto.randomUUID(), text: String(form.get("text")) };
      await insertTodo(request, item);
      return { items: [...current.items, item] };
    },
  },
});
```

**Save in the handler.** The server forgets everything else after the request. Save only what the form changes, here one new item. `current` is what the loader read when this form arrived. If you save a whole list made from it, two forms sent quickly can overwrite each other.

## 2. Use it in a route {#use}

```tsx
// app/routes/todos.tsx
import { useJods } from "jods/react-router";
import { todoStore } from "../stores/todos";
import { todoServer } from "../stores/todos.server";

export const action = todoServer.action;

export default function Todos() {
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

In 4.5 and 4.6, this form gets new fields each time the page renders again, so typed text can get lost. To keep it, use React Router's own `<Form method="post">`, or `<fetcher.Form method="post">` from `useFetcher()`, with `<input type="hidden" name="_jods_handler" value="addTodo" />` in it. There, the text also stays after a send. If that form can show another item, give it `key={item.id}`.

## 3. Bring the data into the browser {#hydration}

The browser has its own copy of the store. Fill it with what the loader sent, once at the start and again after each form:

```tsx
// app/root.tsx
import { useEffect } from "react";
import { Links, Meta, Outlet, Scripts, useLoaderData } from "react-router";
import { rehydrateClient, withJods } from "jods/react-router";
import { todoStore } from "./stores/todos";
import { todoServer } from "./stores/todos.server";

export const loader = withJods([todoServer]);

export default function Root() {
  const data = useLoaderData();
  // After a form, React Router loads again. Put the new data into the store
  useEffect(() => rehydrateClient(data.__jods, [todoStore]), [data]);

  // "<" is escaped, so that a text with "</script>" cannot break out
  const json = JSON.stringify(data.__jods).replace(/</g, "\\u003c");
  return (
    <html lang="en">
      <head>
        <Meta />
        <Links />
      </head>
      <body>
        <Outlet />
        <script
          dangerouslySetInnerHTML={{ __html: `window.__JODS_DATA__ = ${json}` }}
        />
        <Scripts />
      </body>
    </html>
  );
}
```

```tsx
// app/entry.client.tsx, before hydrateRoot()
import { rehydrateClient } from "jods/react-router";
import { todoStore } from "./stores/todos";

rehydrateClient((window as any).__JODS_DATA__, [todoStore]);
```

Without the last file, React first draws the start values and warns that the page is different. Without the `useEffect`, a sent form does not show on the page.

Load every store here, in the root route. If only the loader of another route returns a store, the browser shows its start values. For data that one page shows, use the loader of that route and `useLoaderData()`, without a store.

:::danger Everything in the store goes to the browser

Leave secret fields out of the store, or take them out in the `loader`.

:::

## Change it in the browser

Write to `.store`. The page follows, but the server does not know about it:

```tsx
<button onClick={() => todoStore.store.items = []}>Hide all</button>
```

`stores` from `useJods()` is for reading.

## State on the server {#state-on-the-server}

A server handles many users in one process, so a store kept in a module would mix up their data. On the server, `defineStore()` therefore never uses its shared store:

- `loader` and `action` work on a new copy of `defaults` for each call. `action` runs the store's `loader` first, so `current` in a handler is the state of the user who sent the form.
- `useJods()`, `useJodsStore()` and `useOptimisticUpdate()` render the loader data of the current request, or `defaults` if no loader returned that store. Export the store's loader, or `withJods([...])`, from the [root route](#hydration).
- `store.store`, `getState()`, `setState()`, `getJodsSnapshot()` and `rehydrateClient()` throw an error. In loaders and actions, use the value that `loader` or `action` returns.
- `createPersistedStore().getState(request)` returns a new store for each call. Pass that one to `persistState()`, because the exported `store` throws too.

A route can add other data to the result of a store's loader: `{ ...(await user.loader(args)), posts }`. Keep the whole result. Its `"__jods:user"` key marks the `user` data as the state of that store, so the page never takes other loader data called `user` for it. `withJods()` data does not need this key.

The server renders these keys as they are. Never return an object whose top-level keys come from someone else, such as a stored document, as loader data by itself. Put it under a name of your own: `{ document }`. If you write `__jods` yourself, include every field of the store, because missing ones are not filled in from `defaults`.

"On the server" means that there is no global `document`. If your server defines one, for example with jsdom, the shared store is used and this protection is off. Unit tests that use `store.store` or `getState()` need a DOM test environment. Class instances in `defaults` are not copied, and a plain `store()` that you create in a module is still shared by all requests.

## Next

- [Every function](https://jods.run/react-router/api-reference.md) of `jods/react-router`
- [Common patterns](https://jods.run/remix/common-patterns.md): errors, checks, steps. They are written for Remix, and work the same here with `jods/react-router`
