---
sidebar_position: 2
---

# Referencia de la API de React Router

Todas las exportaciones están disponibles desde `jods/react-router`.

## `defineStore(config)`

Crea un store con nombre, validación de esquema, handlers opcionales y métodos `loader` / `action` al estilo Remix/RR.

```ts
const user = defineStore({
  name: "user",
  schema: j.object({ name: j.string() }),
  defaults: { name: "" },
  handlers: {
    rename({ current, form }) {
      return { ...current, name: String(form.get("name") || "") };
    },
  },
  async loader({ request }) {
    return { name: "Ada" };
  },
});

export const loader = user.loader;
export const action = user.action;
```

`action` lee `_jods_handler` de `FormData`, ejecuta el handler nombrado, valida con `schema.parse` y devuelve `{ [name]: json(store) }`. En el servidor cada llamada tiene su propio estado: consulta [Estado en el servidor](./index.md#state-on-the-server).

## `withJods(stores, loaderFn?)`

Loader de orden superior que ejecuta el `loader` de cada store y luego fusiona los datos del loader del usuario con `__jods`:

```ts
export const loader = withJods([user, cart], async ({ request }) => {
  return { locale: "en" };
});
// => { locale: "en", __jods: { user: {...}, cart: {...} } }
```

## `rehydrateClient(snapshot, stores)`

Aplica los datos de instantánea `__jods` sobre los envoltorios `defineStore` del cliente mediante `Object.assign(store.store, snap)`.

## `useJods(storeOrStores, handlers?)`

Devuelve `{ stores, actions, loaderData }`.

- Un solo store: `stores` es el estado reactivo + métodos del store; `actions[handler]` es `{ fetcher, Form }` de `useJodsForm`.
- Varios stores: pasa un mapa de handlers `{ [storeName]: string[] }`.

## Formularios e UI pendiente

- `useJodsForm(store, handler)` - `Form` de fetcher con `_jods_handler` y `__jods_action` (`${store.name}.${handler}`).
- `useJodsFetchers(actionId)` - filtra `useFetchers()` por `__jods_action`.
- `useJodsTransition(actionId?)` - filtra `useNavigation()` de la misma forma.
- `useOptimisticUpdate(store, actionName, optimisticData)` - estado optimista mientras los fetchers coincidentes envían.

## Persistencia

- `createCookieStorage({ cookie, request, limits? })` - `PersistStorage` respaldado por un `Cookie` de React Router (`createCookie` de `react-router`).
- `createPersistedStore(options)` - auxiliares de petición/respuesta alrededor de un store de jods. En el servidor, `getState(request)` devuelve un store nuevo en cada llamada.
- `useClientPersist(storage, store, options?)` - hook de persistencia solo del navegador (seguro para SSR).

## Reexportaciones principales

`store`, `computed`, `json`, `diff`, auxiliares de persist y `j` / `jod` se reexportan por conveniencia. Prefiere importar las APIs principales desde `jods` / `jods/zod` cuando quieras el máximo tree-shaking del código de framework no usado.
