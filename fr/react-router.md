# React Router

> `jods/react-router` est pour les apps [React Router](https://reactrouter.com) avec des loaders et des actions. Une seule définition contient les valeurs de départ d'un store, son loader, ses gestionnaires de formulaires et la vérification de ses données.

**Sans loaders ni actions,** utilisez [`jods/react`](https://jods.run/fr/guides/framework-integrations.md#react-integration). C'est plus simple.

```bash
npm install jods react-router zod
```

React Router 7 et 8 fonctionnent. Nous testons avec la 8. Avec la version 6, la compilation s'arrête et dit que `useFetcher` n'est pas exporté.

## 1. Définir le store {#quick-start}

Faites deux fichiers : ce que les deux côtés connaissent, et ce que seul le serveur fait. En un seul fichier, l'app ne compile pas, car le navigateur ne peut pas importer `db.server`.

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

**Enregistrez dans le gestionnaire.** Le serveur oublie tout le reste après la requête. Enregistrez seulement ce que le formulaire change, ici un nouvel élément. `current` est ce que le loader a lu à l'arrivée de ce formulaire. Si vous enregistrez une liste entière faite à partir de lui, deux formulaires envoyés rapidement peuvent s'écraser.

## 2. L'utiliser dans une route {#use}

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

Avec la 4.5 et la 4.6, ce formulaire reçoit de nouveaux champs à chaque nouveau rendu de la page : le texte saisi peut donc se perdre. Pour le garder, utilisez le `<Form method="post">` de React Router, ou `<fetcher.Form method="post">` de `useFetcher()`, avec `<input type="hidden" name="_jods_handler" value="addTodo" />` dedans. Le texte y reste aussi après l'envoi. Si ce formulaire peut afficher un autre élément, donnez-lui `key={item.id}`.

## 3. Amener les données dans le navigateur {#hydration}

Le navigateur a sa propre copie du store. Remplissez-la avec ce que le loader a envoyé, une fois au début, puis après chaque formulaire :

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
  // Après un formulaire, React Router recharge. Placer les nouvelles données dans le store
  useEffect(() => rehydrateClient(data.__jods, [todoStore]), [data]);

  // "<" est échappé pour qu'un texte avec "</script>" ne puisse pas s'échapper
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
// app/entry.client.tsx, avant hydrateRoot()
import { rehydrateClient } from "jods/react-router";
import { todoStore } from "./stores/todos";

rehydrateClient((window as any).__JODS_DATA__, [todoStore]);
```

Sans le dernier fichier, React affiche d'abord les valeurs de départ et signale que la page est différente. Sans le `useEffect`, le résultat d'un formulaire envoyé n'apparaît pas sur la page.

Chargez tous les stores ici, dans la route racine. Si seul le loader d'une autre route retourne un store, le navigateur affiche ses valeurs de départ. Pour les données qu'une seule page affiche, utilisez le loader de cette route et `useLoaderData()`, sans store.

:::danger Tout ce qui est dans le store arrive dans le navigateur

Laissez les champs secrets hors du store, ou retirez-les dans le `loader`.

:::

## Le modifier dans le navigateur

Écrivez dans `.store`. La page suit, mais le serveur n'en sait rien :

```tsx
<button onClick={() => todoStore.store.items = []}>Tout masquer</button>
```

`stores` de `useJods()` sert à lire.

## État sur le serveur {#state-on-the-server}

Un serveur traite de nombreux utilisateurs dans un seul processus : un store gardé dans un module mélangerait donc leurs données. C'est pourquoi, sur le serveur, `defineStore()` n'utilise jamais son store partagé :

- `loader` et `action` travaillent sur une nouvelle copie de `defaults` à chaque appel. `action` exécute d'abord le `loader` du store : dans un handler, `current` est donc l'état de l'utilisateur qui a envoyé le formulaire.
- `useJods()`, `useJodsStore()` et `useOptimisticUpdate()` affichent les données du loader de la requête en cours, ou `defaults` si aucun loader n'a renvoyé ce store. Exportez le loader du store, ou `withJods([...])`, depuis la [route racine](#hydration).
- `store.store`, `getState()`, `setState()`, `getJodsSnapshot()` et `rehydrateClient()` lèvent une erreur. Dans les loaders et les actions, utilisez la valeur renvoyée par `loader` ou `action`.
- `createPersistedStore().getState(request)` renvoie un nouveau store à chaque appel. Passez celui-ci à `persistState()`, car le `store` exporté lève aussi une erreur.

Une route peut ajouter d'autres données au résultat du loader d'un store : `{ ...(await user.loader(args)), posts }`. Gardez le résultat complet. Sa clé `"__jods:user"` marque les données `user` comme l'état de ce store : la page ne le confond donc jamais avec d'autres données de loader nommées `user`. Les données de `withJods()` n'ont pas besoin de cette clé.

Le serveur affiche ces clés telles quelles. Ne renvoyez jamais comme données de loader un objet dont les clés de premier niveau viennent de quelqu'un d'autre, comme un document enregistré. Placez-le sous un nom à vous : `{ document }`. Si vous écrivez `__jods` vous-même, incluez tous les champs du store, car ceux qui manquent ne sont pas complétés par `defaults`.

Un état défini uniquement par une action disparaît après la requête. Enregistrez-le dans le handler, par exemple dans une base de données, une session ou un cookie, et relisez-le dans `loader`.

« Sur le serveur » signifie qu'il n'y a pas de `document` global. Si votre serveur en définit un, par exemple avec jsdom, le store partagé est utilisé et cette protection est inactive. Les tests unitaires qui utilisent `store.store` ou `getState()` ont besoin d'un environnement de test avec DOM. Les instances de classes dans `defaults` ne sont pas copiées, et un `store()` ordinaire créé dans un module reste partagé par toutes les requêtes.

## Suite

- [Toutes les fonctions](https://jods.run/fr/react-router/api-reference.md) de `jods/react-router`
- [Motifs courants](https://jods.run/fr/remix/common-patterns.md) : erreurs, vérifications, étapes. Ils sont écrits pour Remix, et marchent de la même façon ici avec `jods/react-router`
