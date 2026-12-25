# React Router y Remix

> Usar un store normal de jods en una aplicación de React Router o Remix

Los dos se reparten el trabajo. Lo que está en tu servidor pasa por el `loader` y la `action` de una ruta. Lo que pertenece al navegador, como un borrador o un menú abierto, es un [`store()`](https://jods.run/es/api-reference.md#store), y un componente lo lee con [`useJods()`](https://jods.run/es/guides/framework-integrations.md#react-integration) de `jods/react`.

```bash
npm install jods
```

El código de aquí es para React Router 7 y 8 con loaders y actions. En Remix 2, importa `Form`, `useActionData` y `useNavigation` desde `@remix-run/react`.

## Un borrador que sobrevive a una recarga {#draft}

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

  // En un efecto: el primer render debe ser igual que en el servidor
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

- **Mientras guarda, el formulario está desactivado,** así nadie escribe un texto que luego se borra. Tras un error, el texto se queda.
- **Sin JavaScript el formulario también guarda.** Tras un error de la `action`, vuelve entonces vacío.

## Un store para varias páginas {#shared}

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

Cualquier página puede leer `ui` de la misma forma. Conserva su valor cuando vas a otra página. Para conservarlo tras una recarga, añade `persist()` en un efecto, como en el borrador.

## Nunca escribas en un store en el servidor {#server}

:::danger Un store que está en un módulo de un servidor lo comparten todos los visitantes

Si un `loader`, una `action` o un render escribe en él, el siguiente visitante ve esos datos. Devuelve los datos desde el `loader` y léelos con `useLoaderData()`.

:::

Los dos stores de arriba son seguros. Solo escriben en ellos los manejadores de eventos y los efectos, y esos se ejecutan solo en el navegador.

## Desde `jods/react-router` y `jods/remix` {#from-version-4}

Las dos partes desaparecen en la versión 5. En la versión 4 siguen funcionando: [React Router](https://github.com/clamstew/jods/tree/v4.10.0/docs/docs/react-router), [Remix](https://github.com/clamstew/jods/tree/v4.10.0/docs/docs/remix).

| Antes | Ahora |
| --- | --- |
| `loader` en `defineStore()`, `withJods()` | El `loader` de la ruta, y `useLoaderData()` |
| `rehydrateClient()`, `getJodsSnapshot()` | Nada. El framework lleva al navegador lo que devuelve un `loader` |
| `handlers` en `defineStore()`, `useJodsForm()`, `connectActionToJods()` | La `action` de la ruta, con `<Form method="post">` o `useFetcher()`. Para varios formularios en una ruta, pon un campo oculto en cada uno y léelo en la `action` |
| `schema` en `defineStore()` | [Zod en la `action`](https://jods.run/es/zod-integration.md#server) |
| `useJods()`, `useJodsStore()` | `useLoaderData()` para datos del servidor, `useJods()` de `jods/react` para un store en el navegador |
| `useJodsFetchers()`, `useJodsTransition()` | `useFetchers()`, `useNavigation()` |
| `useOptimisticUpdate()` | `fetcher.formData`, que tiene el valor nuevo mientras se envía |
| `useClientPersist()` | [`usePersist()`](https://jods.run/es/state-persistence.md#framework-integration) de `jods/react`, o `persist()` como en el borrador |
| `createCookieStorage()`, `createPersistedStore()` | `createCookie()` o `createCookieSessionStorage()` del framework. Da otro nombre a la cookie nueva, porque la antigua tiene su propio formato |
| `store`, `computed`, `json`, `diff` | Los mismos nombres desde `jods` |
| `persist` y lo que va con él | Los mismos nombres desde `jods/persist` |

## Remix 3 {#remix-3}

Remix 3 no usa React, así que `jods/react` no funciona ahí. Usa `store()` con [`jods/element` o `jods/h`](https://jods.run/es/guides/web-components.md).
