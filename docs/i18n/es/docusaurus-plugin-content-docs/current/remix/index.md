---
sidebar_position: 1
title: Resumen de la integración con Remix
description: Usa un store de jods con loaders, actions y formularios de Remix
---

# 💿 🐿️ 🦆 Remix

`jods/remix` es para Remix 2. Una sola definición contiene los valores iniciales de un store, su loader, sus manejadores de formularios y la comprobación de sus datos. ¿Una app nueva? Remix 2 continúa como React Router, así que usa [`jods/react-router`](../react-router/index.md).

```bash
npm install jods zod
```

## 1. Define el store

```ts
// app/jods/user.jods.ts
import { defineStore } from "jods/remix";
import { j } from "jods/zod";
import { getUser, saveUser } from "~/db.server";

export const user = defineStore({
  name: "user",
  schema: j.object({ name: j.string(), email: j.string() }),
  defaults: { name: "", email: "" },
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

**Guarda en el manejador.** El servidor olvida todo lo demás después de la petición.

## 2. Úsalo en una ruta

```tsx
// app/routes/profile.tsx
import { useJods } from "jods/remix";
import { user } from "~/jods/user.jods";

export const action = user.action;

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

## 3. Lleva los datos al navegador {#hydration}

El navegador tiene su propia copia del store. Llénala con lo que envió el loader, una vez al principio y otra después de cada formulario:

```tsx
// app/root.tsx
import { useEffect } from "react";
import { Outlet, Scripts, useLoaderData } from "@remix-run/react";
import { rehydrateClient, withJods } from "jods/remix";
import { user } from "./jods/user.jods";

export const loader = withJods([user]);

export default function App() {
  const data = useLoaderData<any>();
  // Tras un formulario, Remix vuelve a cargar. Pon los datos nuevos en el store
  useEffect(() => rehydrateClient(data.__jods, [user]), [data]);

  // Se escapa "<" para que un texto con "</script>" no pueda salirse
  const json = JSON.stringify(data.__jods).replace(/</g, "\\u003c");
  return (
    <html lang="en">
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

Sin el último archivo, React dibuja primero los valores iniciales y avisa de que la página es distinta. Sin el `useEffect`, el resultado de un formulario enviado no aparece en la página.

:::danger Todo lo que hay en el store llega al navegador

Deja los campos secretos fuera del store, o quítalos en el `loader`:

```ts
loader: async ({ request }) => {
  const { passwordHash, ...safe } = await getUser(request);
  return safe;
},
```

:::

## Cámbialo en el navegador

Escribe en `.store`. La página lo sigue, pero el servidor no se entera:

```tsx
<button onClick={() => (user.store.name = "Pip")}>Call me Pip</button>
```

`stores` de `useJods()` es para leer.

## Siguiente

- [`useJods`](/remix/useJods): un hook para el estado y los formularios
- [Patrones habituales](/remix/common-patterns): errores, comprobaciones, pasos
- [Migrar una app](/remix/migration-guide), ruta por ruta
- [Estado en el servidor](/remix/api-reference#state-on-the-server), y [todas las funciones](/remix/api-reference)
