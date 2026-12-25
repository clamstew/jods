---
sidebar_position: 5
title: Référence de l'API
description: Toutes les fonctions de jods/remix
---

# 📚 Référence de l'API : jods/remix

C'est votre première fois ? Commencez par l'[aperçu](/remix).

## `defineStore(options)` {#definestoreoptions}

| Option | Ce que c'est |
| --- | --- |
| `name` | Un nom qu'aucun autre store ne porte |
| `defaults` | Les valeurs de départ |
| `schema` | Un schéma [Zod](/zod-integration), ou tout objet avec `parse()`. Nécessaire si vous avez des gestionnaires |
| `loader` | `({ request }) => state` |
| `handlers` | `({ current, form, request }) => state`, un par formulaire |

Vous recevez un objet avec :

- `loader` et `action`, à exporter depuis une route
- `store`, `getState()` et `setState(part)`, pour le navigateur seulement

`action` trouve le gestionnaire grâce au champ caché `_jods_handler`, vérifie ce qu'il retourne avec `schema`, et répond `{ [name]: state }`.

Placez `loader` et `handlers` dans un [fichier `.server`](/remix#define). Avec un import de `db.server` dans le fichier du store, l'app ne compile pas.

## État sur le serveur {#state-on-the-server}

Un serveur traite de nombreux utilisateurs dans un seul processus : un store gardé dans un module mélangerait donc leurs données. C'est pourquoi, sur le serveur, `defineStore()` n'utilise jamais son store partagé :

- `loader` et `action` travaillent sur une nouvelle copie de `defaults` à chaque appel. `action` exécute d'abord le `loader` du store : dans un handler, `current` est donc l'état de l'utilisateur qui a envoyé le formulaire.
- `useJods()`, `useJodsStore()` et `useOptimisticUpdate()` affichent les données du loader de la requête en cours, ou `defaults` si aucun loader n'a renvoyé ce store. Exportez le loader du store, ou `withJods([...])`, depuis la [route racine](/remix#hydration).
- `store.store`, `getState()`, `setState()`, `getJodsSnapshot()` et `rehydrateClient()` lèvent une erreur. Dans les loaders et les actions, utilisez la valeur renvoyée par `loader` ou `action`.
- `createPersistedStore().getState(request)` renvoie un nouveau store à chaque appel. Passez celui-ci à `persistState()`, car le `store` exporté lève aussi une erreur.

Une route peut ajouter d'autres données au résultat du loader d'un store : `{ ...(await user.loader(args)), posts }`. Gardez le résultat complet. Sa clé `"__jods:user"` marque les données `user` comme l'état de ce store : la page ne le confond donc jamais avec d'autres données de loader nommées `user`. Les données de `withJods()` n'ont pas besoin de cette clé.

Le serveur affiche ces clés telles quelles. Ne renvoyez jamais comme données de loader un objet dont les clés de premier niveau viennent de quelqu'un d'autre, comme un document enregistré. Placez-le sous un nom à vous : `{ document }`. Si vous écrivez `__jods` vous-même, incluez tous les champs du store, car ceux qui manquent ne sont pas complétés par `defaults`.

Un état défini uniquement par une action disparaît après la requête. Enregistrez-le dans le handler, par exemple dans une base de données, une session ou un cookie, et relisez-le dans `loader`.

« Sur le serveur » signifie qu'il n'y a pas de `document` global. Si votre serveur en définit un, par exemple avec jsdom, le store partagé est utilisé et cette protection est inactive. Les tests unitaires qui utilisent `store.store` ou `getState()` ont besoin d'un environnement de test avec DOM. Les instances de classes dans `defaults` ne sont pas copiées, et un `store()` ordinaire créé dans un module reste partagé par toutes les requêtes.

## `withJods(stores, loaderFn?)` {#withjodsstores-loaderfn}

Un loader pour plusieurs stores, avec vos propres données à côté :

```ts
export const loader = withJods([user, cart], async ({ request }) => ({
  flash: await getFlash(request),
}));
// { flash: "Saved", __jods: { user: {…}, cart: {…} } }
```

## `rehydrateClient(snapshot, stores)` {#rehydrateclientjodssnapshot-stores}

Place les données du loader dans les stores du navigateur. Toute app en a besoin, dans `entry.client.tsx` et dans la route racine. [L'aperçu](/remix#hydration) montre les deux.

## `useJods(store, handlers?)` {#usejods}

L'état, les formulaires et les données du loader dans un seul hook. Il a [sa propre page](/remix/useJods).

## `useJodsStore(store)` {#usejodsstorestore}

Retourne seulement l'état, pour la lecture. Le composant se rend de nouveau quand le store du navigateur change.

```tsx
const { name, email } = useJodsStore<User>(user);
```

## `useJodsForm(store, handler)` {#usejodsformstore-handlername}

Retourne `{ Form, fetcher }`. `Form` envoie ses champs à ce gestionnaire, et `fetcher` est l'objet [`useFetcher`](https://remix.run/docs/en/main/hooks/use-fetcher) de Remix lui-même.

```tsx
const { Form, fetcher } = useJodsForm(user, "updateProfile");
const saving = fetcher.state !== "idle";
```

## `useJodsFetchers(actionId)` {#usejodsfetchersactionid}

Dit à n'importe quel composant si un formulaire est en cours d'envoi : `{ isSubmitting, isComplete, count, fetchers }`. L'id est le nom du store et le gestionnaire.

**Dans Remix, le formulaire a besoin d'un champ de plus,** sinon rien n'est trouvé :

```tsx
const { isSubmitting } = useJodsFetchers("cart.addItem");

<Form>
  <input type="hidden" name="__jods_action" value="cart.addItem" />
  <button disabled={isSubmitting}>Add</button>
</Form>;
```

Dans le composant qui contient le formulaire, `fetcher.state` est plus simple.

## `useOptimisticUpdate(store, handler, update)` {#useoptimisticupdatestore-actionname-optimisticdatafn}

Retourne l'état avec votre changement pendant l'envoi du formulaire, puis l'état normal. Dans Remix, le formulaire a besoin du même champ `__jods_action`.

```tsx
const { items } = useOptimisticUpdate(cart, "addItem", current => ({
  items: [...current.items, newItem],
}));
```

## `useJodsTransition(actionId?)` {#usejodstransitionactionid}

Retourne `{ isSubmitting, isPending, formData }` pour la navigation normale entre les pages. Il ne voit pas les formulaires de `useJods()` et `useJodsForm()`, car ils ne naviguent pas.

## Enregistrer dans un cookie {#cookie-storage}

`createCookieStorage` lit un cookie dans la requête. Après `setItem()`, placez-le dans la réponse avec `commitToHeaders()` :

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

Chaque clé est enregistrée à part dans le cookie. Utilisez la même clé pour lire et pour écrire. Un cookie enregistré avant que les clés soient stockées se lit encore avec n'importe quelle clé. Un navigateur garde environ 4 ko.

## Autres fonctions

- `createPersistedStore({ initialState, key?, storage? })` vous donne `getState(request)` et `persistState(response, state)`, avec votre propre code pour lire et écrire.
- `useClientPersist(storage, store, options?)` est comme [`usePersist`](/state-persistence#framework-integration).
- `getJodsSnapshot(stores)` retourne l'état de plusieurs stores par nom, dans le navigateur seulement.
- `connectActionToJods(store, action)` exécute votre action et retourne son résultat. En 4.5, elle ne met pas le store à jour : déplacez plutôt le code dans un gestionnaire.

`store`, `computed`, `json`, `diff` et les fonctions de persist sont aussi exportés ici. Importez-les plutôt depuis `jods` et `jods/persist`.

## Différences avec React Router {#differences}

`jods/react-router` a les mêmes fonctions, et :

- il ajoute le champ `__jods_action` pour vous
- les cookies viennent de `react-router`, pas de `@remix-run/node`
