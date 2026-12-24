# React Router

> `jods/react-router` es para apps de [React Router](https://reactrouter.com) con loaders y actions. Una sola definición contiene los valores iniciales de un store, su loader, sus manejadores de formularios y la comprobación de sus datos.

**Sin loaders ni actions,** usa [`jods/react`](https://jods.run/es/guides/framework-integrations.md#react-integration). Es más sencillo.

```bash
npm install jods react-router zod
```

Funcionan React Router 7 y 8. Probamos con la 8. Con la versión 6, la compilación se detiene y dice que `useFetcher` no se exporta.

## 1. Define el store {#quick-start}

Haz dos archivos: lo que saben los dos lados, y lo que solo hace el servidor. En un solo archivo la app no compila, porque el navegador no puede importar `db.server`.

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

**Guarda en el manejador.** El servidor olvida todo lo demás después de la petición. Guarda solo lo que cambia el formulario, aquí un elemento nuevo. `current` es lo que leyó el loader cuando llegó este formulario. Si guardas una lista entera hecha a partir de él, dos formularios enviados seguidos pueden pisarse.

## 2. Úsalo en una ruta {#use}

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

En la 4.5 y la 4.6, este formulario recibe campos nuevos cada vez que la página se renderiza de nuevo, así que el texto escrito puede perderse. Para conservarlo, usa el `<Form method="post">` propio de React Router, o `<fetcher.Form method="post">` de `useFetcher()`, con `<input type="hidden" name="_jods_handler" value="addTodo" />` dentro. Ahí, el texto también se queda después de enviar. Si ese formulario puede mostrar otro elemento, ponle `key={item.id}`.

## 3. Lleva los datos al navegador {#hydration}

El navegador tiene su propia copia del store. Llénala con lo que envió el loader, una vez al principio y otra después de cada formulario:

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
  // Tras un formulario, React Router vuelve a cargar. Pon los datos nuevos en el store
  useEffect(() => rehydrateClient(data.__jods, [todoStore]), [data]);

  // Se escapa "<" para que un texto con "</script>" no pueda salirse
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
// app/entry.client.tsx, antes de hydrateRoot()
import { rehydrateClient } from "jods/react-router";
import { todoStore } from "./stores/todos";

rehydrateClient((window as any).__JODS_DATA__, [todoStore]);
```

Sin el último archivo, React dibuja primero los valores iniciales y avisa de que la página es distinta. Sin el `useEffect`, el resultado de un formulario enviado no aparece en la página.

Carga aquí, en la ruta raíz, todos los stores. Si solo el loader de otra ruta devuelve un store, el navegador muestra sus valores iniciales. Para los datos que muestra una sola página, usa el loader de esa ruta y `useLoaderData()`, sin store.

:::danger Todo lo que hay en el store llega al navegador

Deja los campos secretos fuera del store, o quítalos en el `loader`.

:::

## Cámbialo en el navegador

Escribe en `.store`. La página lo sigue, pero el servidor no se entera:

```tsx
<button onClick={() => todoStore.store.items = []}>Ocultar todo</button>
```

`stores` de `useJods()` es para leer.

## Estado en el servidor {#state-on-the-server}

Un servidor atiende a muchos usuarios en un solo proceso, así que un store guardado en un módulo mezclaría sus datos. Por eso, en el servidor `defineStore()` nunca usa su store compartido:

- `loader` y `action` trabajan sobre una copia nueva de `defaults` en cada llamada. `action` ejecuta primero el `loader` del store, así que `current` en un handler es el estado del usuario que envió el formulario.
- `useJods()`, `useJodsStore()` y `useOptimisticUpdate()` renderizan los datos del loader de la petición actual, o `defaults` si ningún loader devolvió ese store. Exporta el loader del store, o `withJods([...])`, desde la [ruta raíz](#hydration).
- `store.store`, `getState()`, `setState()`, `getJodsSnapshot()` y `rehydrateClient()` lanzan un error. En loaders y actions, usa el valor que devuelve `loader` o `action`.
- `createPersistedStore().getState(request)` devuelve un store nuevo en cada llamada. Pasa ese a `persistState()`, porque el `store` exportado también lanza un error.

Una ruta puede añadir otros datos al resultado del loader de un store: `{ ...(await user.loader(args)), posts }`. Conserva el resultado completo. Su clave `"__jods:user"` marca los datos `user` como el estado de ese store, así que la página nunca lo confunde con otros datos de loader llamados `user`. Los datos de `withJods()` no necesitan esta clave.

El servidor renderiza estas claves tal cual. Nunca devuelvas como datos de loader un objeto cuyas claves de primer nivel vengan de otra persona, como un documento guardado. Ponlo bajo un nombre propio: `{ document }`. Si escribes `__jods` tú mismo, incluye todos los campos del store, porque los que falten no se completan con `defaults`.

El estado que solo ha fijado una action desaparece al terminar la petición. Guárdalo en el handler, por ejemplo en una base de datos, sesión o cookie, y vuelve a leerlo en `loader`.

"En el servidor" significa que no existe un `document` global. Si tu servidor define uno, por ejemplo con jsdom, se usa el store compartido y esta protección no actúa. Las pruebas unitarias que usan `store.store` o `getState()` necesitan un entorno de pruebas con DOM. Las instancias de clases en `defaults` no se copian, y un `store()` normal creado en un módulo sigue siendo compartido por todas las peticiones.

## Siguiente

- [Todas las funciones](https://jods.run/es/react-router/api-reference.md) de `jods/react-router`
- [Patrones habituales](https://jods.run/es/remix/common-patterns.md): errores, comprobaciones, pasos. Están escritos para Remix, y aquí funcionan igual con `jods/react-router`
