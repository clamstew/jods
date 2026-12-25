---
sidebar_position: 5
title: Referencia de la API
description: Todas las funciones de jods/remix
---

# 📚 Referencia de la API: jods/remix

¿Es tu primera vez? Empieza por el [resumen](/remix).

## `defineStore(options)` {#definestoreoptions}

| Opción | Qué es |
| --- | --- |
| `name` | Un nombre que ningún otro store tiene |
| `defaults` | Los valores iniciales |
| `schema` | Un esquema de [Zod](/zod-integration), o cualquier objeto con `parse()`. Hace falta si tienes manejadores |
| `loader` | `({ request }) => state` |
| `handlers` | `({ current, form, request }) => state`, uno por cada formulario |

Recibes un objeto con:

- `loader` y `action`, para exportar desde una ruta
- `store`, `getState()` y `setState(part)`, solo para el navegador

`action` encuentra el manejador por el campo oculto `_jods_handler`, comprueba con `schema` lo que devuelve, y responde `{ [name]: state }`.

Pon `loader` y `handlers` en un [archivo `.server`](/remix#define). Con un import de `db.server` en el archivo del store, la app no compila.

## Estado en el servidor {#state-on-the-server}

Un servidor atiende a muchos usuarios en un solo proceso, así que un store guardado en un módulo mezclaría sus datos. Por eso, en el servidor `defineStore()` nunca usa su store compartido:

- `loader` y `action` trabajan sobre una copia nueva de `defaults` en cada llamada. `action` ejecuta primero el `loader` del store, así que `current` en un handler es el estado del usuario que envió el formulario.
- `useJods()`, `useJodsStore()` y `useOptimisticUpdate()` renderizan los datos del loader de la petición actual, o `defaults` si ningún loader devolvió ese store. Exporta el loader del store, o `withJods([...])`, desde la [ruta raíz](/remix#hydration).
- `store.store`, `getState()`, `setState()`, `getJodsSnapshot()` y `rehydrateClient()` lanzan un error. En loaders y actions, usa el valor que devuelve `loader` o `action`.
- `createPersistedStore().getState(request)` devuelve un store nuevo en cada llamada. Pasa ese a `persistState()`, porque el `store` exportado también lanza un error.

Una ruta puede añadir otros datos al resultado del loader de un store: `{ ...(await user.loader(args)), posts }`. Conserva el resultado completo. Su clave `"__jods:user"` marca los datos `user` como el estado de ese store, así que la página nunca lo confunde con otros datos de loader llamados `user`. Los datos de `withJods()` no necesitan esta clave.

El servidor renderiza estas claves tal cual. Nunca devuelvas como datos de loader un objeto cuyas claves de primer nivel vengan de otra persona, como un documento guardado. Ponlo bajo un nombre propio: `{ document }`. Si escribes `__jods` tú mismo, incluye todos los campos del store, porque los que falten no se completan con `defaults`.

El estado que solo ha fijado una action desaparece al terminar la petición. Guárdalo en el handler, por ejemplo en una base de datos, sesión o cookie, y vuelve a leerlo en `loader`.

"En el servidor" significa que no existe un `document` global. Si tu servidor define uno, por ejemplo con jsdom, se usa el store compartido y esta protección no actúa. Las pruebas unitarias que usan `store.store` o `getState()` necesitan un entorno de pruebas con DOM. Las instancias de clases en `defaults` no se copian, y un `store()` normal creado en un módulo sigue siendo compartido por todas las peticiones.

## `withJods(stores, loaderFn?)` {#withjodsstores-loaderfn}

Un loader para varios stores, junto con tus propios datos:

```ts
export const loader = withJods([user, cart], async ({ request }) => ({
  flash: await getFlash(request),
}));
// { flash: "Saved", __jods: { user: {…}, cart: {…} } }
```

## `rehydrateClient(snapshot, stores)` {#rehydrateclientjodssnapshot-stores}

Pone los datos del loader en los stores del navegador. Toda app lo necesita, en `entry.client.tsx` y en la ruta raíz. [El resumen](/remix#hydration) muestra las dos cosas.

## `useJods(store, handlers?)` {#usejods}

Estado, formularios y datos del loader en un solo hook. Tiene [su propia página](/remix/useJods).

## `useJodsStore(store)` {#usejodsstorestore}

Devuelve solo el estado, para leer. El componente se vuelve a renderizar cuando cambia el store del navegador.

```tsx
const { name, email } = useJodsStore<User>(user);
```

## `useJodsForm(store, handler)` {#usejodsformstore-handlername}

Devuelve `{ Form, fetcher }`. `Form` envía sus campos a ese manejador, y `fetcher` es el objeto [`useFetcher`](https://remix.run/docs/en/main/hooks/use-fetcher) del propio Remix.

```tsx
const { Form, fetcher } = useJodsForm(user, "updateProfile");
const saving = fetcher.state !== "idle";
```

## `useJodsFetchers(actionId)` {#usejodsfetchersactionid}

Dice a cualquier componente si se está enviando un formulario: `{ isSubmitting, isComplete, count, fetchers }`. El id es el nombre del store y el manejador.

**En Remix, el formulario necesita un campo más,** o no se encuentra nada:

```tsx
const { isSubmitting } = useJodsFetchers("cart.addItem");

<Form>
  <input type="hidden" name="__jods_action" value="cart.addItem" />
  <button disabled={isSubmitting}>Add</button>
</Form>;
```

En el componente que tiene el formulario, `fetcher.state` es más sencillo.

## `useOptimisticUpdate(store, handler, update)` {#useoptimisticupdatestore-actionname-optimisticdatafn}

Devuelve el estado con tu cambio incluido mientras se envía el formulario, y después el estado normal. En Remix, el formulario necesita el mismo campo `__jods_action`.

```tsx
const { items } = useOptimisticUpdate(cart, "addItem", current => ({
  items: [...current.items, newItem],
}));
```

## `useJodsTransition(actionId?)` {#usejodstransitionactionid}

Devuelve `{ isSubmitting, isPending, formData }` de la navegación normal entre páginas. No ve los formularios de `useJods()` y `useJodsForm()`, porque estos no navegan.

## Guardar en una cookie {#cookie-storage}

`createCookieStorage` lee una cookie de la petición. Después de `setItem()`, ponla en la respuesta con `commitToHeaders()`:

```ts
import { createCookie, json, redirect } from "@remix-run/node";
import { createCookieStorage } from "jods/remix";

const cookie = createCookie("prefs", { maxAge: 60 * 60 * 24 * 7 });

export async function loader({ request }) {
  const saved = await createCookieStorage({ cookie, request }).getItem("prefs");
  return json({ prefs: saved ? JSON.parse(saved) : { theme: "light" } });
}

export async function action({ request }) {
  const form = await request.formData();
  const storage = createCookieStorage({ cookie, request });
  await storage.setItem("prefs", JSON.stringify({ theme: form.get("theme") }));

  const headers = new Headers();
  await storage.commitToHeaders(headers);
  return redirect("/settings", { headers });
}
```

Cada clave se guarda por separado en la cookie. Usa la misma clave para leer y para escribir. Una cookie guardada antes de que se guardaran las claves se sigue leyendo con cualquier clave. Un navegador guarda unos 4 kB.

## Otras funciones

- `createPersistedStore({ initialState, key?, storage? })` te da `getState(request)` y `persistState(response, state)`, con tu propio código para leer y escribir.
- `useClientPersist(storage, store, options?)` es como [`usePersist`](/state-persistence#framework-integration).
- `getJodsSnapshot(stores)` devuelve el estado de varios stores por nombre, solo en el navegador.
- `connectActionToJods(store, action)` ejecuta tu action y devuelve su resultado. En la 4.5 no actualiza el store, así que mejor pasa el código a un manejador.

`store`, `computed`, `json`, `diff` y las funciones de persist también se exportan aquí. Es mejor importarlas de `jods` y `jods/persist`.

## Diferencias con React Router {#differences}

`jods/react-router` tiene las mismas funciones, y:

- pone el campo `__jods_action` por ti
- las cookies vienen de `react-router`, no de `@remix-run/node`
