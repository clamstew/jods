---
sidebar_position: 3
title: Migrer vers jods
description: Passer une app Remix aux stores jods, route par route
---

# 🚀 Passer des loaders et actions à jods

Vous pouvez le faire route par route. Les routes sans jods continuent de marcher.

**Est-ce que cela vaut la peine ?** Si une page affiche seulement ce que le loader a retourné, laissez-la telle quelle. Un store aide quand plusieurs composants partagent des données, ou quand la page les modifie.

## 1. Avant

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

## 2. Mettre les données dans un store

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

## 3. L'utiliser dans la route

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

Faites ensuite une fois [l'étape 3 de l'aperçu](/remix#hydration). Elle charge le store dans `root.tsx` et l'amène dans le navigateur.

## Envoyer les gens vers une autre page {#-handling-redirects}

Lancez le redirect dans un gestionnaire, ou dans un loader pour les pages qui demandent une connexion :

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
