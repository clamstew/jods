---
sidebar_position: 1
title: Remix Integration Overview
description: Use a jods store with Remix loaders, actions and forms
---

# 💿 🐿️ 🦆 Remix

`jods/remix` is for Remix 2. One definition holds a store's start values, its loader, its form handlers and the check of its data. A new app? Remix 2 lives on as React Router, so take [`jods/react-router`](../react-router/index.md).

```bash
npm install jods zod
```

## 1. Define the store {#define}

Make two files: what both sides know, and what only the server does. In one file the app does not build, because the browser cannot import `db.server`.

```ts
// app/jods/user.jods.ts
import { defineStore } from "jods/remix";
import { j } from "jods/zod";

export const user = defineStore({
  name: "user",
  schema: j.object({ name: j.string(), email: j.string() }),
  defaults: { name: "", email: "" },
});
```

```ts
// app/jods/user.server.ts
import { defineStore } from "jods/remix";
import { getUser, saveUser } from "~/db.server";
import { user } from "./user.jods";

export const userServer = defineStore({
  ...user,
  loader: async ({ request }) => getUser(request),
  handlers: {
    async updateProfile({ current, form, request }) {
      const next = {
        ...current,
        name: String(form.get("name")),
        email: String(form.get("email")),
      };
      await saveUser(request, next);
      return next;
    },
  },
});
```

**Save in the handler.** The server forgets everything else after the request. `current` is what the loader read when this form arrived. If you save a whole list made from it, two forms sent quickly can overwrite each other. Save only the item that changes.

## 2. Use it in a route {#use}

```tsx
// app/routes/profile.tsx
import { useJods } from "jods/remix";
import { user } from "~/jods/user.jods";
import { userServer } from "~/jods/user.server";

export const action = userServer.action;

export default function Profile() {
  const { stores, actions } = useJods(user, "updateProfile");
  return (
    <>
      <h1>Hello, {stores.name}</h1>
      <actions.updateProfile.Form>
        <input name="name" defaultValue={stores.name} />
        <input name="email" type="email" defaultValue={stores.email} />
        <button type="submit">Save</button>
      </actions.updateProfile.Form>
    </>
  );
}
```

In 4.5 and 4.6, this form gets new fields each time the page renders again, so typed text can get lost. To keep it, use Remix's own `<Form method="post">`, or `<fetcher.Form method="post">` from `useFetcher()`, with `<input type="hidden" name="_jods_handler" value="updateProfile" />` in it. There, the text also stays after a send. If that form can show another item, give it `key={item.id}`.

## 3. Bring the data into the browser {#hydration}

The browser has its own copy of the store. Fill it with what the loader sent, once at the start and again after each form:

```tsx
// app/root.tsx
import { useEffect } from "react";
import { Links, Meta, Outlet, Scripts, useLoaderData } from "@remix-run/react";
import { rehydrateClient, withJods } from "jods/remix";
import { user } from "./jods/user.jods";
import { userServer } from "./jods/user.server";

export const loader = withJods([userServer]);

export default function App() {
  const data = useLoaderData<any>();
  // After a form, Remix loads again. Put the new data into the store
  useEffect(() => rehydrateClient(data.__jods, [user]), [data]);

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
// app/entry.client.tsx
import { RemixBrowser } from "@remix-run/react";
import { rehydrateClient } from "jods/remix";
import { hydrateRoot } from "react-dom/client";
import { user } from "./jods/user.jods";

rehydrateClient((window as any).__JODS_DATA__, [user]);
hydrateRoot(document, <RemixBrowser />);
```

Without the last file, React first draws the start values and warns that the page is different. Without the `useEffect`, a sent form does not show on the page.

Load every store here, in the root route. If only the loader of another route returns a store, the browser shows its start values. For data that one page shows, use the loader of that route and `useLoaderData()`, without a store.

:::danger Everything in the store goes to the browser

Leave secret fields out of the store, or take them out in the `loader`:

```ts
loader: async ({ request }) => {
  const { passwordHash, ...safe } = await getUser(request);
  return safe;
},
```

:::

## Change it in the browser

Write to `.store`. The page follows, but the server does not know about it:

```tsx
<button onClick={() => user.store.name = "Pip"}>Call me Pip</button>
```

`stores` from `useJods()` is for reading.

## Next

- [`useJods`](/remix/useJods): one hook for state and forms
- [Common patterns](/remix/common-patterns): errors, checks, steps
- [Move an app over](/remix/migration-guide), one route at a time
- [State on the server](/remix/api-reference#state-on-the-server), and [every function](/remix/api-reference)
