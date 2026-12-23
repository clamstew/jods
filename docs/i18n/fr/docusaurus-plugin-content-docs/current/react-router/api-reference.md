---
sidebar_position: 2
---

# Référence de l'API React Router

Tous les exports sont disponibles depuis `jods/react-router`.

## `defineStore(config)`

Crée un store nommé avec validation de schéma, handlers facultatifs et méthodes `loader` / `action` de style Remix/RR.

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

`action` lit `_jods_handler` depuis `FormData`, exécute le handler nommé, valide avec `schema.parse` et retourne `{ [name]: json(store) }`. Sur le serveur, chaque appel a son propre état : voir [État sur le serveur](./index.md#state-on-the-server).

## `withJods(stores, loaderFn?)`

Loader d'ordre supérieur qui exécute le `loader` de chaque store, puis fusionne les données du loader utilisateur avec `__jods` :

```ts
export const loader = withJods([user, cart], async ({ request }) => {
  return { locale: "en" };
});
// => { locale: "en", __jods: { user: {...}, cart: {...} } }
```

## `rehydrateClient(snapshot, stores)`

Applique les données d'instantané `__jods` sur les wrappers `defineStore` client via `Object.assign(store.store, snap)`.

## `useJods(storeOrStores, handlers?)`

Retourne `{ stores, actions, loaderData }`.

- Un seul store : `stores` est l'état réactif + les méthodes du store ; `actions[handler]` est `{ fetcher, Form }` depuis `useJodsForm`.
- Plusieurs stores : passez une carte de handlers `{ [storeName]: string[] }`.

## Formulaires et UI en attente

- `useJodsForm(store, handler)` - `Form` fetcher avec `_jods_handler` et `__jods_action` (`${store.name}.${handler}`).
- `useJodsFetchers(actionId)` - filtre `useFetchers()` par `__jods_action`.
- `useJodsTransition(actionId?)` - filtre `useNavigation()` de la même façon.
- `useOptimisticUpdate(store, actionName, optimisticData)` - état optimiste pendant que les fetchers correspondants soumettent.

## Persistance

- `createCookieStorage({ cookie, request, limits? })` - `PersistStorage` adossé à un `Cookie` React Router (`createCookie` depuis `react-router`).
- `createPersistedStore(options)` - aides requête/réponse autour d'un store jods. Sur le serveur, `getState(request)` renvoie un nouveau store à chaque appel.
- `useClientPersist(storage, store, options?)` - hook de persistance uniquement navigateur (sûr pour le SSR).

## Réexports principaux

`store`, `computed`, `json`, `diff`, les aides persist et `j` / `jod` sont réexportés par commodité. Préférez importer les APIs principales depuis `jods` / `jods/zod` lorsque vous voulez le maximum de tree-shaking du code framework inutilisé.
