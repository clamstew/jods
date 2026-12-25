# React Router and Remix

> Use a plain jods store in a React Router or Remix app

The two share the work. What is on your server goes through the `loader` and the `action` of a route. What belongs to the browser, such as a draft or an open menu, is a [`store()`](https://jods.run/api-reference.md#store), and a component reads it with [`useJods()`](https://jods.run/guides/framework-integrations.md#react-integration) from `jods/react`.

```bash
npm install jods
```

The code here is for React Router 7 and 8 with loaders and actions. In Remix 2, import `Form`, `useActionData` and `useNavigation` from `@remix-run/react`.

## A draft that survives a reload {#draft}

```tsx
// app/routes/new-post.tsx
import { useEffect } from "react";
import { Form, useActionData, useNavigation } from "react-router";
import { store } from "jods";
import { persist } from "jods/persist/local";
import { useJods } from "jods/react";
import { createPost } from "../db.server";

const draft = store({ title: "", body: "" });

export async function action({ request }: { request: Request }) {
  const form = await request.formData();
  const title = String(form.get("title") ?? "").trim();
  if (!title) return { error: "Write a title first." };
  await createPost({ title, body: String(form.get("body") ?? "") });
  return { error: "" };
}

export default function NewPost() {
  const { title, body } = useJods(draft);
  const result = useActionData<typeof action>();
  const saving = useNavigation().state !== "idle";

  // In an effect: the first render must be the same as on the server
  useEffect(() => persist(draft, "new-post"), []);

  useEffect(() => {
    if (result && !result.error) {
      Object.assign(draft, { title: "", body: "" });
    }
  }, [result]);

  return (
    <Form method="post">
      <fieldset disabled={saving}>
        <input
          name="title"
          required
          value={title}
          onChange={event => draft.title = event.target.value}
        />
        <textarea
          name="body"
          value={body}
          onChange={event => draft.body = event.target.value}
        />
        <button>{saving ? "Saving…" : "Save"}</button>
      </fieldset>
      {result?.error && <p role="alert">{result.error}</p>}
    </Form>
  );
}
```

- **While it saves, the form is off,** so nobody types text that is then cleared. After an error, the text stays.
- **Without JavaScript the form saves too.** After an error from the `action`, it then comes back empty.

## One store for several pages {#shared}

```ts
// app/ui.ts
import { store } from "jods";

export const ui = store({ sidebarOpen: false });
```

```tsx
// app/components/SidebarButton.tsx
import { useJods } from "jods/react";
import { ui } from "../ui";

export function SidebarButton() {
  const { sidebarOpen } = useJods(ui);
  return (
    <button onClick={() => ui.sidebarOpen = !sidebarOpen}>
      {sidebarOpen ? "Hide" : "Show"} the sidebar
    </button>
  );
}
```

Any page can read `ui` in the same way. It keeps its value when you go to another page. To keep it after a reload, add `persist()` in an effect, as in the draft.

## Never write to a store on the server {#server}

:::danger A store in a module on a server is shared by all visitors

If a `loader`, an `action` or a render writes to it, the next visitor sees that data. Return data from the `loader`, and read it with `useLoaderData()`.

:::

The two stores above are safe. Only event handlers and effects write to them, and those run only in the browser.

## From `jods/react-router` and `jods/remix` {#from-version-4}

Both parts are gone since version 5. They still work in version 4: [React Router](https://github.com/clamstew/jods/tree/v4.10.0/docs/docs/react-router), [Remix](https://github.com/clamstew/jods/tree/v4.10.0/docs/docs/remix).

| Before | Now |
| --- | --- |
| `loader` in `defineStore()`, `withJods()` | The `loader` of the route, and `useLoaderData()` |
| `rehydrateClient()`, `getJodsSnapshot()` | Nothing. The framework brings what a `loader` returns into the browser |
| `handlers` in `defineStore()`, `useJodsForm()`, `connectActionToJods()` | The `action` of the route, with `<Form method="post">` or `useFetcher()`. For several forms in one route, put a hidden field in each and read it in the `action` |
| `schema` in `defineStore()` | [Zod in the `action`](https://jods.run/zod-integration.md#server) |
| `useJods()`, `useJodsStore()` | `useLoaderData()` for data from the server, `useJods()` from `jods/react` for a store in the browser |
| `useJodsFetchers()`, `useJodsTransition()` | `useFetchers()`, `useNavigation()` |
| `useOptimisticUpdate()` | `fetcher.formData`, which has the new value while it is sent |
| `useClientPersist()` | [`usePersist()`](https://jods.run/state-persistence.md#framework-integration) from `jods/react`, or `persist()` as in the draft |
| `createCookieStorage()`, `createPersistedStore()` | `createCookie()` or `createCookieSessionStorage()` of the framework. Give the new cookie another name, because the old one has its own format |
| `store`, `computed`, `json`, `diff` | The same names from `jods` |
| `persist` and what belongs to it | The same names from `jods/persist` |

## Remix 3 {#remix-3}

Remix 3 does not use React, so `jods/react` does not work there. Use `store()` with [`jods/element` or `jods/h`](https://jods.run/guides/web-components.md).
