---
sidebar_position: 1
title: Aperçu de l'intégration Remix
description: Utiliser un store jods avec les loaders, actions et formulaires de Remix
---

# 💿 🐿️ 🦆 Remix

`jods/remix` est pour Remix 2. Une seule définition contient les valeurs de départ d'un store, son loader, ses gestionnaires de formulaires et la vérification de ses données. Une nouvelle app ? Remix 2 continue sous le nom de React Router : prenez donc [`jods/react-router`](../react-router/index.md).

```bash
npm install jods zod
```

## 1. Définir le store {#define}

Faites deux fichiers : ce que les deux côtés connaissent, et ce que seul le serveur fait. En un seul fichier, l'app ne compile pas, car le navigateur ne peut pas importer `db.server`.

```ts
// app/jods/user.jods.ts
import { defineStore } from "jods/remix";
import { j } from "jods/zod";

export const user = defineStore({
  name: "user",
  schema: j.object({ name: j.string(), email: j.string() }),
  defaults: { name: "", email: "" },
});
```

```ts
// app/jods/user.server.ts
import { defineStore } from "jods/remix";
import { getUser, saveUser } from "~/db.server";
import { user } from "./user.jods";

export const userServer = defineStore({
  ...user,
  loader: async ({ request }) => getUser(request),
  handlers: {
    async updateProfile({ current, form, request }) {
      const next = {
        ...current,
        name: String(form.get("name")),
        email: String(form.get("email")),
      };
      await saveUser(request, next);
      return next;
    },
  },
});
```

**Enregistrez dans le gestionnaire.** Le serveur oublie tout le reste après la requête. `current` est ce que le loader a lu à l'arrivée de ce formulaire. Si vous enregistrez une liste entière faite à partir de lui, deux formulaires envoyés rapidement peuvent s'écraser. Enregistrez seulement l'élément qui change.

## 2. L'utiliser dans une route {#use}

```tsx
// app/routes/profile.tsx
import { useJods } from "jods/remix";
import { user } from "~/jods/user.jods";
import { userServer } from "~/jods/user.server";

export const action = userServer.action;

export default function Profile() {
  const { stores, actions } = useJods(user, "updateProfile");
  return (
    <>
      <h1>Hello, {stores.name}</h1>
      <actions.updateProfile.Form>
        <input name="name" defaultValue={stores.name} />
        <input name="email" type="email" defaultValue={stores.email} />
        <button type="submit">Save</button>
      </actions.updateProfile.Form>
    </>
  );
}
```

Avec la 4.5 et la 4.6, ce formulaire reçoit de nouveaux champs à chaque nouveau rendu de la page : le texte saisi peut donc se perdre. Pour le garder, utilisez le `<Form method="post">` de Remix, ou `<fetcher.Form method="post">` de `useFetcher()`, avec `<input type="hidden" name="_jods_handler" value="updateProfile" />` dedans. Le texte y reste aussi après l'envoi. Si ce formulaire peut afficher un autre élément, donnez-lui `key={item.id}`.

## 3. Amener les données dans le navigateur {#hydration}

Le navigateur a sa propre copie du store. Remplissez-la avec ce que le loader a envoyé, une fois au début, puis après chaque formulaire :

```tsx
// app/root.tsx
import { useEffect } from "react";
import { Links, Meta, Outlet, Scripts, useLoaderData } from "@remix-run/react";
import { rehydrateClient, withJods } from "jods/remix";
import { user } from "./jods/user.jods";
import { userServer } from "./jods/user.server";

export const loader = withJods([userServer]);

export default function App() {
  const data = useLoaderData<any>();
  // Après un formulaire, Remix recharge. Placer les nouvelles données dans le store
  useEffect(() => rehydrateClient(data.__jods, [user]), [data]);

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
// app/entry.client.tsx
import { RemixBrowser } from "@remix-run/react";
import { rehydrateClient } from "jods/remix";
import { hydrateRoot } from "react-dom/client";
import { user } from "./jods/user.jods";

rehydrateClient((window as any).__JODS_DATA__, [user]);
hydrateRoot(document, <RemixBrowser />);
```

Sans le dernier fichier, React affiche d'abord les valeurs de départ et signale que la page est différente. Sans le `useEffect`, le résultat d'un formulaire envoyé n'apparaît pas sur la page.

Chargez tous les stores ici, dans la route racine. Si seul le loader d'une autre route retourne un store, le navigateur affiche ses valeurs de départ. Pour les données qu'une seule page affiche, utilisez le loader de cette route et `useLoaderData()`, sans store.

:::danger Tout ce qui est dans le store arrive dans le navigateur

Laissez les champs secrets hors du store, ou retirez-les dans le `loader` :

```ts
loader: async ({ request }) => {
  const { passwordHash, ...safe } = await getUser(request);
  return safe;
},
```

:::

## Le modifier dans le navigateur

Écrivez dans `.store`. La page suit, mais le serveur n'en sait rien :

```tsx
<button onClick={() => user.store.name = "Pip"}>Call me Pip</button>
```

`stores` de `useJods()` sert à lire.

## Suite

- [`useJods`](/remix/useJods) : un hook pour l'état et les formulaires
- [Motifs courants](/remix/common-patterns) : erreurs, vérifications, étapes
- [Migrer une app](/remix/migration-guide), route par route
- [État sur le serveur](/remix/api-reference#state-on-the-server), et [toutes les fonctions](/remix/api-reference)
