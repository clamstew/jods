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
import { getUser, saveUser } from "~/db.server";

export const user = defineStore({
  name: "user",
  schema: j.object({ name: j.string() }),
  defaults: { name: "" },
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

export const action = user.action;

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

Throw the redirect in a handler, or in a loader for pages that need a login:

```ts
import { redirect } from "@remix-run/node";

export const account = defineStore({
  name: "account",
  schema: Account,
  defaults: { id: "", name: "" },
  loader: async ({ request }) => {
    const user = await findUser(request);
    if (!user) throw redirect("/login");
    return user;
  },
  handlers: {
    async create({ form }) {
      const user = await createUser(String(form.get("name")));
      throw redirect(`/users/${user.id}`);
    },
  },
});
```
