---
sidebar_position: 3
title: Migrar a jods
description: Pasa una app de Remix a stores de jods, ruta por ruta
---

# 🚀 Pasar de loaders y actions a jods

Puedes hacerlo ruta por ruta. Las rutas sin jods siguen funcionando.

**¿Vale la pena?** Si una página solo muestra lo que devolvió el loader, déjala como está. Un store ayuda cuando varios componentes comparten datos, o cuando la página los cambia.

## 1. Antes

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

## 2. Pon los datos en un store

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

## 3. Úsalo en la ruta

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

Después haz una vez [el paso 3 del resumen](/remix#hydration). Carga el store en `root.tsx` y lo lleva al navegador.

## Enviar a la gente a otra página {#-handling-redirects}

Lanza el redirect en un manejador, o en un loader para las páginas que piden iniciar sesión:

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
