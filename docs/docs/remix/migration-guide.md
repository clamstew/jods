---
sidebar_position: 3
title: Migrating to jods
description: Move a Remix app to jods stores, one route at a time
---

# 🚀 Move from loaders and actions to jods

You can do this one route at a time. Routes without jods keep working.

**Is it worth it?** If a page only shows what the loader returned, keep it as it is. A store helps when several components share data, or when the page changes it.

## 1. Before

```tsx
export const loader = async ({ request }) => json({ user: await getUser(request) });

export const action = async ({ request }) => {
  const form = await request.formData();
  await saveUser(request, { name: form.get("name") });
  return redirect("/profile");
};

export default function Profile() {
  const { user } = useLoaderData();
  return (
    <Form method="post">
      <input name="name" defaultValue={user.name} />
      <button type="submit">Save</button>
    </Form>
  );
}
```

## 2. Put the data into a store

```ts
// app/jods/user.jods.ts
import { defineStore } from "jods/remix";
import { j } from "jods/zod";

export const user = defineStore({
  name: "user",
  schema: j.object({ name: j.string() }),
  defaults: { name: "" },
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
    async rename({ current, form, request }) {
      const next = { ...current, name: String(form.get("name")) };
      await saveUser(request, next);
      return next;
    },
  },
});
```

## 3. Use it in the route

```tsx
import { useJods } from "jods/remix";
import { user } from "~/jods/user.jods";
import { userServer } from "~/jods/user.server";

export const action = userServer.action;

export default function Profile() {
  const { stores, actions } = useJods(user, "rename");
  return (
    <actions.rename.Form>
      <input name="name" defaultValue={stores.name} />
      <button type="submit">Save</button>
    </actions.rename.Form>
  );
}
```

Then do [step 3 of the overview](/remix#hydration) once. It loads the store in `root.tsx` and brings it into the browser.

## Send people to another page {#-handling-redirects}

Throw the redirect in a handler:

```ts
// app/jods/account.server.ts
import { redirect } from "@remix-run/node";

export const accountServer = defineStore({
  ...account,
  loader: async ({ request }) => {
    const user = await findUser(request);
    return user ? { name: user.name } : account.defaults;
  },
  handlers: {
    async create({ form }) {
      const user = await createUser(String(form.get("name")));
      throw redirect(`/users/${user.id}`);
    },
  },
});
```

For a page that needs a login, throw it in the loader of that route:

```tsx
// app/routes/account.tsx
export async function loader({ request }) {
  if (!(await findUser(request))) throw redirect("/login");
  return null;
}
```

Not in the loader of a store. The root route calls that one for every page, so for `/login` too, and the redirect would never end. A store's loader returns the start values if nobody is logged in.

Check the login in each handler too, because a form can be sent without opening the page:

```ts
async rename({ current, form, request }) {
  const me = await findUser(request);
  if (!me) throw redirect("/login");
  const name = String(form.get("name"));
  await saveName(me.id, name);
  return { ...current, name };
},
```
