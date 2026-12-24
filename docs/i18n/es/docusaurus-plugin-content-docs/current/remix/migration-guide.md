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

## 3. Úsalo en la ruta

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

Después haz una vez [el paso 3 del resumen](/remix#hydration). Carga el store en `root.tsx` y lo lleva al navegador.

## Enviar a la gente a otra página {#-handling-redirects}

Lanza el redirect en un manejador:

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

Para una página que pide iniciar sesión, lánzalo en el loader de esa ruta:

```tsx
// app/routes/account.tsx
export async function loader({ request }) {
  if (!(await findUser(request))) throw redirect("/login");
  return null;
}
```

No en el loader de un store. La ruta raíz lo llama para todas las páginas, también para `/login`, y el redirect no terminaría nunca. El loader de un store devuelve los valores iniciales si nadie ha iniciado sesión.

Comprueba el inicio de sesión también en cada manejador, porque un formulario se puede enviar sin abrir la página:

```ts
async rename({ current, form, request }) {
  const me = await findUser(request);
  if (!me) throw redirect("/login");
  const name = String(form.get("name"));
  await saveName(me.id, name);
  return { ...current, name };
},
```
