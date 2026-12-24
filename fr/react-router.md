# Intégration React Router

> `jods/react-router` relie les stores jods aux apps [React Router](https://reactrouter.com) en mode framework : loaders, actions, hydratation client et formulaires fetcher.

Il reflète l'API existante de [`jods/remix`](https://jods.run/fr/remix.md) contre le paquet `react-router` plutôt que `@remix-run/*`. **Le support Remix reste** (`jods/remix` n'est ni retiré ni déprécié).

Discussion associée : [#27](https://github.com/clamstew/jods/issues/27) (SPA / React Router vs Remix). Un utilitaire de configuration simplifié en un seul appel est suivi séparément pour Remix sous [#28](https://github.com/clamstew/jods/issues/28) et ne fait pas encore partie de cette entrée.

## Versions prises en charge

Peer facultatif : **`react-router >= 7.0.0`**.

| Ligne | Statut |
| --- | --- |
| React Router **7** (p. ex. 7.18.x) | Prise en charge - lignée « framework mode » de Remix |
| React Router **8** (p. ex. 8.5.x) | Prise en charge - dernière version actuelle ; peer React ≥ 19.2.7 |

Ce paquet est développé et testé contre React Router 8. L'usage SPA de React Router seul, sans loaders/actions, peut continuer d'utiliser `jods/react` ; cette entrée cible les flux loader/action + hydratation.

## Installation

```bash
npm install jods react-router
# React Router 8 a aussi besoin d'un React 19 récent :
npm install react react-dom
```

## Démarrage rapide

```tsx
// app/stores/todo.ts
import { defineStore } from "jods/react-router";
import { j } from "jods/zod";

export const todoStore = defineStore({
  name: "todos",
  schema: j.object({
    items: j.array(j.object({ id: j.string(), text: j.string() })),
  }),
  defaults: { items: [] },
  handlers: {
    addTodo({ current, form }) {
      return {
        items: [
          ...current.items,
          { id: crypto.randomUUID(), text: String(form.get("text") || "") },
        ],
      };
    },
  },
  async loader() {
    // charger depuis la DB / cookies / etc.
    return { items: [] };
  },
});
```

```tsx
// app/routes/todos.tsx
import { withJods, useJods } from "jods/react-router";
import { todoStore } from "../stores/todo";

export const loader = withJods([todoStore]);
export const action = todoStore.action;

export default function TodosRoute() {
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

### Hydratation

1. Le loader racine enveloppe les stores avec `withJods` afin que les données du loader incluent `__jods`.
2. Le document racine sérialise cet instantané (par exemple `window.__JODS_DATA__ = …`).
3. L'entrée client appelle `rehydrateClient(window.__JODS_DATA__, [todoStore])` avant d'hydrater.

```tsx
// app/entry.client.tsx
import { rehydrateClient } from "jods/react-router";
import { todoStore } from "./stores/todo";

rehydrateClient((window as any).__JODS_DATA__, [todoStore]);
```

## État sur le serveur {#state-on-the-server}

Un serveur traite de nombreux utilisateurs dans un seul processus : un store gardé dans un module mélangerait donc leurs données. C'est pourquoi, sur le serveur, `defineStore()` n'utilise jamais son store partagé :

- `loader` et `action` travaillent sur une nouvelle copie de `defaults` à chaque appel. `action` exécute d'abord le `loader` du store : dans un handler, `current` est donc l'état de l'utilisateur qui a envoyé le formulaire.
- `useJods()`, `useJodsStore()` et `useOptimisticUpdate()` affichent les données du loader de la requête en cours, ou `defaults` si aucun loader n'a renvoyé ce store. Exportez le loader du store, ou `withJods([...])`, depuis une route de la page.
- `store.store`, `getState()`, `setState()`, `getJodsSnapshot()` et `rehydrateClient()` lèvent une erreur. Dans les loaders et les actions, utilisez la valeur renvoyée par `loader` ou `action`.
- `createPersistedStore().getState(request)` renvoie un nouveau store à chaque appel. Passez celui-ci à `persistState()`, car le `store` exporté lève aussi une erreur.

Une route peut ajouter d'autres données au résultat du loader d'un store : `{ ...(await user.loader(args)), posts }`. Gardez le résultat complet. Sa clé `"__jods:user"` marque les données `user` comme l'état de ce store : la page ne le confond donc jamais avec d'autres données de loader nommées `user`. Les données de `withJods()` n'ont pas besoin de cette clé.

Le serveur affiche ces clés telles quelles. Ne renvoyez jamais comme données de loader un objet dont les clés de premier niveau viennent de quelqu'un d'autre, comme un document enregistré. Placez-le sous un nom à vous : `{ document }`. Si vous écrivez `__jods` vous-même, incluez tous les champs du store, car ceux qui manquent ne sont pas complétés par `defaults`.

Un état défini uniquement par une action disparaît après la requête. Enregistrez-le dans le handler, par exemple dans une base de données, une session ou un cookie, et relisez-le dans `loader`.

« Sur le serveur » signifie qu'il n'y a pas de `document` global. Si votre serveur en définit un, par exemple avec jsdom, le store partagé est utilisé et cette protection est inactive. Les tests unitaires qui utilisent `store.store` ou `getState()` ont besoin d'un environnement de test avec DOM. Les instances de classes dans `defaults` ne sont pas copiées, et un `store()` ordinaire créé dans un module reste partagé par toutes les requêtes.

## Aperçu de l'API

| Export | Rôle |
| --- | --- |
| `defineStore` | Store nommé + schéma de type Zod + handlers + `loader` / `action` |
| `withJods` | HOF de loader qui fusionne `{ __jods: … }` dans les données du loader |
| `getJodsSnapshot` | Carte d'instantanés à partir d'un tableau de wrappers defineStore (navigateur uniquement) |
| `rehydrateClient` | Appliquer l'instantané serveur aux stores client |
| `useJods` | État réactif + formulaires d'action + données du loader |
| `useJodsStore` / `useJodsForm` | Hooks de plus bas niveau |
| `useJodsFetchers` / `useJodsTransition` / `useOptimisticUpdate` | UI en attente |
| `createCookieStorage` / `createPersistedStore` / `useClientPersist` | Aides de persistance |
| `j` / `jod`, `store`, `computed`, `json`, `diff` | Réexports de commodité |

Les soumissions de formulaires définissent `_jods_handler` (pour `defineStore.action`) et `__jods_action` (pour les aides fetcher/transition).

Voir la [référence de l'API](https://jods.run/fr/react-router/api-reference.md) pour les signatures et les détails d'hydratation.

## Remix vs React Router

| Sujet | `jods/remix` | `jods/react-router` |
| --- | --- | --- |
| Peer du paquet | `@remix-run/react` | `react-router` |
| Types de cookie | `@remix-run/node` | `react-router` (`createCookie`) |
| Forme de l'API | Même surface conceptuelle | Même surface conceptuelle |
| Statut | Conservé et maintenu | Nouvelle entrée facultative |

Choisissez **une** intégration par app. Les apps Remix qui utilisent déjà `jods/remix` doivent le conserver ; les nouvelles apps React Router en mode framework doivent utiliser `jods/react-router`.
