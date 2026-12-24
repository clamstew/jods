# Référence de l'API React Router

> Tout ce qui est ici vient de `jods/react-router`. `jods/remix` a les mêmes fonctions, avec [deux différences](https://jods.run/fr/remix/api-reference.md#differences).

## `defineStore(config)`

| Champ | Ce que c'est |
| --- | --- |
| `name` | Un nom qu'aucun autre store ne porte |
| `defaults` | Les valeurs de départ |
| `schema` | Un schéma [Zod](https://jods.run/fr/zod-integration.md), ou tout objet avec `parse()`. Nécessaire si vous avez des gestionnaires |
| `loader` | `({ request }) => state` |
| `handlers` | `({ current, form, request }) => state`, un par formulaire |

Vous recevez le même objet, avec `loader` et `action` prêts à être exportés depuis une route, et pour le navigateur `store`, `getState()` et `setState(part)`.

`action` trouve le gestionnaire grâce au champ caché `_jods_handler`, vérifie ce qu'il retourne avec `schema`, et répond `{ [name]: state }`. Pour aller à une autre page, lancez un `redirect()` dans le gestionnaire. Voir aussi [État sur le serveur](https://jods.run/fr/react-router.md#state-on-the-server).

Placez `loader` et `handlers` dans un [fichier `.server`](https://jods.run/fr/react-router.md#quick-start). Avec un import de `db.server` dans le fichier du store, l'app ne compile pas.

## `withJods(stores, loaderFn?)`

Un loader pour plusieurs stores, avec vos propres données à côté :

```ts
export const loader = withJods([user, cart], async ({ request }) => ({
  locale: getLocale(request),
}));
// { locale: "en", __jods: { user: {…}, cart: {…} } }
```

Le loader de chaque store ne reçoit que `{ request }`, sans `params` ni les données des autres stores.

## `rehydrateClient(snapshot, stores)`

Place les données du loader dans les stores du navigateur. Voir [où l'appeler](https://jods.run/fr/react-router.md#hydration).

## `useJods(store, handlers?)`

Retourne `{ stores, actions, loaderData }`.

| | Un store | Plusieurs stores |
| --- | --- | --- |
| Appel | `useJods(user, ["rename"])` | `useJods([user, todos], { user: ["rename"], todos: ["add"] })` |
| Lire | `stores.name` | `stores.user.name` |
| Formulaire | `<actions.rename.Form>` | `<actions.user.rename.Form>` |

Chaque action a aussi le `fetcher` : `actions.rename.fetcher.state !== "idle"` signifie que le formulaire est en cours d'envoi. `loaderData` est ce que le loader de cette route a retourné.

`useJodsStore(store)` ne donne que l'état, et `useJodsForm(store, handler)` que `{ Form, fetcher }`.

## Pendant l'envoi d'un formulaire

- `useJodsFetchers("user.rename")` retourne `{ isSubmitting, isComplete, count, fetchers }` pour ce gestionnaire, depuis n'importe quel composant.
- `useOptimisticUpdate(store, handler, (current) => part)` retourne l'état avec `part` pendant l'envoi du formulaire.
- `useJodsTransition(id?)` suit la navigation normale entre les pages. Il ne voit pas les formulaires de `useJods()`, car ils ne naviguent pas.

## Enregistrer

- `createCookieStorage({ cookie, request, limits? })` : voir [Enregistrer dans un cookie](https://jods.run/fr/remix/api-reference.md#cookie-storage)
- `createPersistedStore({ initialState, key?, storage? })` : `getState(request)` et `persistState(response, state)`, avec votre propre code pour lire et écrire
- `useClientPersist(storage, store, options?)` : comme [`usePersist`](https://jods.run/fr/state-persistence.md#framework-integration)

## Le reste

`getJodsSnapshot(stores)` retourne l'état de plusieurs stores, dans le navigateur seulement. `store`, `computed`, `json`, `diff` et les fonctions de persist sont aussi exportés ici. Importez-les plutôt depuis `jods` et `jods/persist`.
