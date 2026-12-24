# Referencia de la API de React Router

> Todo lo de aquí viene de `jods/react-router`. `jods/remix` tiene las mismas funciones, con [dos diferencias](https://jods.run/es/remix/api-reference.md#differences).

## `defineStore(config)`

| Campo | Qué es |
| --- | --- |
| `name` | Un nombre que ningún otro store tiene |
| `defaults` | Los valores iniciales |
| `schema` | Un esquema de [Zod](https://jods.run/es/zod-integration.md), o cualquier objeto con `parse()`. Hace falta si tienes manejadores |
| `loader` | `({ request }) => state` |
| `handlers` | `({ current, form, request }) => state`, uno por cada formulario |

Recibes el mismo objeto, con `loader` y `action` listos para exportar desde una ruta, y para el navegador `store`, `getState()` y `setState(part)`.

`action` encuentra el manejador por el campo oculto `_jods_handler`, comprueba con `schema` lo que devuelve, y responde `{ [name]: state }`. Para ir a otra página, lanza un `redirect()` en el manejador. Mira también [Estado en el servidor](https://jods.run/es/react-router.md#state-on-the-server).

Pon `loader` y `handlers` en un [archivo `.server`](https://jods.run/es/react-router.md#quick-start). Con un import de `db.server` en el archivo del store, la app no compila.

## `withJods(stores, loaderFn?)`

Un loader para varios stores, junto con tus propios datos:

```ts
export const loader = withJods([user, cart], async ({ request }) => ({
  locale: getLocale(request),
}));
// { locale: "en", __jods: { user: {…}, cart: {…} } }
```

El loader de cada store recibe solo `{ request }`, sin `params` y sin los datos de los demás stores.

## `rehydrateClient(snapshot, stores)`

Pone los datos del loader en los stores del navegador. Mira [dónde llamarlo](https://jods.run/es/react-router.md#hydration).

## `useJods(store, handlers?)`

Devuelve `{ stores, actions, loaderData }`.

| | Un store | Varios stores |
| --- | --- | --- |
| Llamada | `useJods(user, ["rename"])` | `useJods([user, todos], { user: ["rename"], todos: ["add"] })` |
| Leer | `stores.name` | `stores.user.name` |
| Formulario | `<actions.rename.Form>` | `<actions.user.rename.Form>` |

Cada acción tiene también el `fetcher`, así que `actions.rename.fetcher.state !== "idle"` significa que el formulario se está enviando. `loaderData` es lo que devolvió el loader de esta ruta.

`useJodsStore(store)` da solo el estado, y `useJodsForm(store, handler)` solo `{ Form, fetcher }`.

## Mientras se envía un formulario

- `useJodsFetchers("user.rename")` devuelve `{ isSubmitting, isComplete, count, fetchers }` de ese manejador, desde cualquier componente.
- `useOptimisticUpdate(store, handler, (current) => part)` devuelve el estado con `part` incluido mientras se envía el formulario.
- `useJodsTransition(id?)` sigue la navegación normal entre páginas. No ve los formularios de `useJods()`, porque estos no navegan.

## Guardar

- `createCookieStorage({ cookie, request, limits? })`: mira [Guardar en una cookie](https://jods.run/es/remix/api-reference.md#cookie-storage)
- `createPersistedStore({ initialState, key?, storage? })`: `getState(request)` y `persistState(response, state)`, con tu propio código para leer y escribir
- `useClientPersist(storage, store, options?)`: como [`usePersist`](https://jods.run/es/state-persistence.md#framework-integration)

## Lo demás

`getJodsSnapshot(stores)` devuelve el estado de varios stores, solo en el navegador. `store`, `computed`, `json`, `diff` y las funciones de persist también se exportan aquí. Es mejor importarlas de `jods` y `jods/persist`.
