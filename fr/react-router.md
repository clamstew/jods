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
import { defineStore, j } from "jods/react-router";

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

## Aperçu de l'API

| Export | Rôle |
| --- | --- |
| `defineStore` | Store nommé + schéma de type Zod + handlers + `loader` / `action` |
| `withJods` | HOF de loader qui fusionne `{ __jods: … }` dans les données du loader |
| `getJodsSnapshot` | Carte d'instantanés à partir d'un tableau de wrappers defineStore |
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
