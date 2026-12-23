---
sidebar_position: 5
title: Référence de l'API
description: Documentation complète de l'API de jods/remix
---

# 📚 Référence de l'API : jods/remix

Ce document fournit une documentation détaillée de l'API pour tous les exports du paquet `jods/remix`.

## 🧩 Fonctions principales

### 🏗️ `defineStore(options)` {#definestoreoptions}

Crée un store réactif avec des handlers et loaders côté serveur.

**Paramètres :**

| Nom                | Type        | Description                                                     |
| ------------------ | ----------- | --------------------------------------------------------------- |
| `options`          | `Object`    | Options de configuration du store                               |
| `options.name`     | `string`    | Nom unique du store (obligatoire)                               |
| `options.schema`   | `ZodSchema` | Schéma Zod pour la validation de types                          |
| `options.defaults` | `Object`    | Valeurs par défaut des propriétés du store                      |
| `options.handlers` | `Object`    | Fonctions handler de formulaires qui traitent les soumissions   |
| `options.loader`   | `Function`  | Fonction asynchrone qui charge les données serveur, similaire aux loaders Remix |

**Retourne :** Un objet store avec les propriétés suivantes :

- 📦 `name` : Le nom du store
- 🔍 `getState()` : Fonction pour obtenir l'état actuel (navigateur uniquement)
- 🔄 `setState(newState)` : Fonction pour mettre à jour l'état (navigateur uniquement)
- ⚡ `actions` : Objet contenant toutes les fonctions handler
- 🗄️ `store` : Le store réactif sous-jacent (navigateur uniquement, voir [État sur le serveur](#state-on-the-server))

**Exemple :**

```typescript
import { defineStore } from "jods/remix";
import { z } from "zod";

export const user = defineStore({
  name: "user",
  schema: z.object({
    name: z.string(),
    email: z.string().email(),
  }),
  defaults: {
    name: "Guest",
    email: "",
  },
  handlers: {
    async updateProfile({ current, form }) {
      return {
        ...current,
        name: form.get("name"),
        email: form.get("email"),
      };
    },
  },
  loader: async ({ request }) => {
    // Charger les données utilisateur
    return { name: "Pip Hazel", email: "pip.hazel@acorn.cache" };
  },
});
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

## 🪝 Hooks React

### 🔌 `useJodsStore(store)` {#usejodsstorestore}

Hook React pour s'abonner à un store jods. C'est le moyen principal d'accéder aux données jods de façon réactive dans vos composants.

**Paramètres :**

| Nom     | Type     | Description                             |
| ------- | -------- | --------------------------------------- |
| `store` | `Object` | Un store jods créé avec defineStore     |

**Retourne :** L'état actuel du store, mis à jour de façon réactive lorsque :

- 📝 Des soumissions de formulaires ont lieu via `useJodsForm()`
- 🖱️ Des mutations du store côté client se produisent
- 🌐 Des lectures serveur mettent à jour le store

**Exemple :**

```tsx
import { useJodsStore } from "jods/remix";
import { user } from "~/jods/user.jods";

function ProfilePage() {
  const userData = useJodsStore(user);

  return (
    <div>
      <h1>Hello, {userData.name}</h1>
      <p>Email: {userData.email}</p>
    </div>
  );
}
```

### 📋 `useJodsForm(store, handlerName)` {#usejodsformstore-handlername}

Crée un wrapper `fetcher.Form` de Remix relié à un handler de store jods.

**Paramètres :**

| Nom           | Type     | Description                                          |
| ------------- | -------- | ---------------------------------------------------- |
| `store`       | `Store`  | Un store jods créé avec `defineStore`                |
| `handlerName` | `string` | Le nom du handler à invoquer à la soumission du formulaire |

**Retourne :** Un objet avec les propriétés suivantes :

- 🔧 `Form` : Un composant de formulaire qui envoie via `useFetcher` de Remix et inclut le champ caché `_jods_handler`
- 📡 `fetcher` : Le fetcher Remix sous-jacent (pour l'état de chargement, `submit` programmatique, etc.)

**Exemple :**

```tsx
import { useJodsForm } from "jods/remix";
import { user } from "~/jods/user.jods";

function ProfileForm() {
  const { Form } = useJodsForm(user, "updateProfile");

  return (
    <Form>
      <input name="name" />
      <input name="email" type="email" />
      <button type="submit">Update Profile</button>
    </Form>
  );
}
```

### 📡 `useJodsFetchers(actionId)` {#usejodsfetchersactionid}

Hook pour suivre l'état de tous les fetchers d'une action spécifique d'un store jods.

**Paramètres :**

| Nom        | Type     | Description                                          |
| ---------- | -------- | ---------------------------------------------------- |
| `actionId` | `string` | L'identifiant de l'action (storeName.actionName)     |

**Retourne :** Un objet avec les propriétés suivantes :

- 🔄 `isSubmitting` : Booléen indiquant si des fetchers sont en cours de soumission
- ✅ `isComplete` : Booléen indiquant si tous les fetchers sont terminés
- 🔢 `count` : Nombre de fetchers pour cette action
- 📦 `fetchers` : Tableau d'objets fetcher

**Exemple :**

```tsx
import { useJodsFetchers } from "jods/remix";

function SubmitButton() {
  const { isSubmitting } = useJodsFetchers("cart.addItem");

  return (
    <button type="submit" disabled={isSubmitting}>
      {isSubmitting ? "Adding..." : "Add to Cart"}
    </button>
  );
}
```

### 🔄 `useJodsTransition(actionId?)` {#usejodstransitionactionid}

Hook pour suivre l'état de transition des soumissions d'actions jods.

**Paramètres :**

| Nom        | Type     | Description                                                 |
| ---------- | -------- | ----------------------------------------------------------- |
| `actionId` | `string` | Identifiant d'action facultatif pour filtrer les transitions |

**Retourne :** Un objet avec les propriétés suivantes :

- 📤 `isSubmitting` : Booléen indiquant si la transition est en soumission
- ⏳ `isPending` : Booléen indiquant si la transition est en attente
- 📝 `formData` : Les données du formulaire en cours de soumission

**Exemple :**

```tsx
import { useJodsTransition } from "jods/remix";

function FormStatus() {
  const { isPending } = useJodsTransition("user.updateProfile");

  return isPending ? <LoadingIndicator /> : null;
}
```

### ⚡ `useOptimisticUpdate(store, actionName, optimisticDataFn)` {#useoptimisticupdatestore-actionname-optimisticdatafn}

Hook pour implémenter des mises à jour d'UI optimistes avec des stores jods.

**Paramètres :**

| Nom                | Type       | Description                                              |
| ------------------ | ---------- | -------------------------------------------------------- |
| `store`            | `Object`   | Un store jods créé avec defineStore                      |
| `actionName`       | `string`   | Le nom de l'action en cours                              |
| `optimisticDataFn` | `Function` | Fonction qui retourne la mise à jour d'état optimiste    |

**Retourne :** L'état optimiste ou l'état actuel s'il n'y a pas de soumission

**Exemple :**

```tsx
import { useOptimisticUpdate } from "jods/remix";
import { todo } from "~/jods/todo.jods";

function TodoList() {
  const optimisticTodos = useOptimisticUpdate(
    todo,
    "toggleComplete",
    (currentState) => ({
      items: currentState.items.map((item) =>
        item.id === toggledId ? { ...item, completed: !item.completed } : item
      ),
    })
  );

  return (
    <ul>
      {optimisticTodos.items.map((item) => (
        <li key={item.id}>{item.text}</li>
      ))}
    </ul>
  );
}
```

## 🔋 Lots avec Remix

Lorsque vous utilisez jods avec Remix, vous devez organiser les opérations par lots de façon à séparer les composants d'UI de la logique du store. Ce motif fonctionne particulièrement bien avec l'architecture basée sur les formulaires de Remix.

### 📦 Motif d'actions du store

Le motif recommandé est de créer un module avec des actions du store qui utilisent les lots, puis d'importer celles-ci dans vos composants de route Remix.

```tsx
// app/jods/todo.jods.js
import { defineStore } from "jods/remix";
import { batch } from "jods/batch";
import { z } from "zod";

export const todo = defineStore({
  name: "todo",
  schema: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        text: z.string(),
        completed: z.boolean(),
      })
    ),
    filter: z.enum(["all", "active", "completed"]).default("all"),
    loading: z.boolean().default(false),
  }),
  defaults: {
    items: [],
    filter: "all",
    loading: false,
  },
  // Handler pour les soumissions de formulaires
  handlers: {
    async addTodo({ current, form }) {
      const text = form.get("text")?.toString() || "";

      // Utiliser les lots pour des mises à jour d'état cohérentes
      batch(current.store, () => {
        current.loading = true;
        current.items = [
          ...current.items,
          { id: crypto.randomUUID(), text, completed: false },
        ];
        current.loading = false;
      });

      return current;
    },
  },
});

// Actions côté client qui utilisent les lots
export function toggleTodo(id) {
  batch(todo.store, () => {
    const items = [...todo.store.items];
    const index = items.findIndex((item) => item.id === id);
    if (index !== -1) {
      items[index] = { ...items[index], completed: !items[index].completed };
      todo.store.items = items;
    }
  });
}

export function clearCompleted() {
  batch(todo.store, () => {
    todo.store.items = todo.store.items.filter((item) => !item.completed);
  });
}
```

Cette approche garde les composants propres et centrés sur l'UI :

```tsx
// app/routes/todos.tsx
import { useJodsStore, useJodsForm } from "jods/remix";
import { todo, toggleTodo, clearCompleted } from "~/jods/todo.jods";

export default function TodosRoute() {
  // Obtenir l'état actuel
  const todoState = useJodsStore(todo);
  // Créer les liaisons de formulaire pour le handler addTodo
  const { Form } = useJodsForm(todo, "addTodo");

  return (
    <div>
      <Form>
        <input name="text" />
        <button type="submit" disabled={todoState.loading}>
          Add Todo
        </button>
      </Form>

      <ul>
        {todoState.items.map((item) => (
          <li key={item.id}>
            <input
              type="checkbox"
              checked={item.completed}
              onChange={() => toggleTodo(item.id)}
            />
            {item.text}
          </li>
        ))}
      </ul>

      <button onClick={clearCompleted}>Clear Completed</button>
    </div>
  );
}
```

## 🔄 Intégration avec Remix

### 🔗 `withJods(stores, loaderFn?)` {#withjodsstores-loaderfn}

Crée un loader Remix qui intègre les stores jods au système de chargement de données de Remix. Cela permet aux données chargées côté serveur d'être disponibles de façon réactive côté client via `useJodsStore`.

**Paramètres :**

| Nom        | Type       | Description                                       |
| ---------- | ---------- | ------------------------------------------------- |
| `stores`   | `Array`    | Tableau de stores jods créés avec defineStore     |
| `loaderFn` | `Function` | Fonction facultative pour fournir des données supplémentaires |

**Retourne :** Une fonction loader compatible Remix

**Motif d'utilisation simplifié :**

Le motif le plus courant est de définir un store dans un fichier jods dédié et d'exporter des fonctions loader et action prêtes à l'emploi :

```typescript
// app/jods/cart.jods.ts
import { defineStore, withJods } from "jods/remix";

export const cart = defineStore({
  name: "cart",
  defaults: { items: [] },
  handlers: {
    async addItem({ current, form }) {
      // Implémentation
    },
  },
  loader: async ({ request }) => {
    // Charger les articles du panier
    return { items: await fetchCartItems(request) };
  },
});

// Exporter un loader et une action prêts pour les routes
// Vous pouvez exporter le loader de deux façons équivalentes :
export const loader = withJods([cart]); // Méthode 1 : Utiliser withJods
// export const loader = cart.loader;    // Méthode 2 : Export direct (plus simple pour un seul store)
export const action = cart.action;
```

Puis dans votre fichier de route :

```typescript
// app/routes/cart.tsx
export { loader, action } from "~/jods/cart.jods";

import { useJodsStore, useJodsForm } from "jods/remix";
import { cart } from "~/jods/cart.jods";

export default function CartRoute() {
  const cartData = useJodsStore(cart);
  const { Form: AddItemForm } = useJodsForm(cart, "addItem");

  return (
    // Implémentation de l'UI
  );
}
```

Ce motif élimine le besoin d'écrire des fonctions loader et action dans vos fichiers de route, ce qui les rend bien plus propres.

**Exemple avec des données supplémentaires :**

```typescript
import { withJods } from "jods/remix";
import { user } from "~/jods/user.jods";
import { cart } from "~/jods/cart.jods";

export const loader = withJods([user, cart], async ({ request }) => {
  // Retourner des données supplémentaires
  return {
    flash: getFlashMessage(request),
  };
});

// Dans votre composant
import { useJodsStore } from "jods/remix";

export default function MyComponent() {
  const userData = useJodsStore(user);
  const cartData = useJodsStore(cart);

  // Utiliser userData et cartData de façon réactive
  return (
    // Implémentation de l'UI
  );
}
```

## 🖥️ Composants serveur

### 🔁 `rehydrateClient(jodsSnapshot, stores)` {#rehydrateclientjodssnapshot-stores}

Fonction cruciale côté client pour réhydrater les stores jods à partir d'instantanés générés par le serveur. Cette fonction doit être appelée dans le fichier d'entrée client de votre app pour garantir que l'état rendu côté serveur soit correctement synchronisé avec les stores jods côté client.

**Pourquoi est-ce nécessaire ?**
**Vous devez utiliser cette fonction dans toute app Remix qui utilise des stores jods.** Pendant le cycle de vie SSR de Remix, les données sont chargées sur le serveur via les loaders, puis envoyées au client dans le HTML initial. Sans hydratation explicite, vos stores jods côté client démarreraient vides, quel que soit ce qui a été chargé sur le serveur. La fonction `rehydrateClient` établit ce pont critique de données du serveur vers le client.

**Quand en avez-vous besoin ?**

- ✅ **Toujours requis** lorsque vous utilisez des stores jods avec Remix, même avec un seul store
- ✅ Ajoutez-le à votre fichier `entry.client.tsx` comme dans l'exemple ci-dessous
- ✅ Incluez tous vos stores jods dans le paramètre tableau de stores
- ❌ Il n'existe pas de version « piles incluses » qui le fasse automatiquement

**Approches alternatives :**

- Pour des projets plus simples, vous pourriez créer une fonction wrapper personnalisée dans votre app qui importe tous les stores et appelle `rehydrateClient` automatiquement
- Une version future de jods pourra fournir une API simplifiée comme `setupJodsRemix()` qui gère cela automatiquement. (voir [issue jods#28](https://github.com/clamstew/jods/issues/28))

**Paramètres :**

| Nom            | Type                  | Description                                                    |
| -------------- | --------------------- | -------------------------------------------------------------- |
| `jodsSnapshot` | `Record<string, any>` | Un objet qui associe les noms de stores à leurs données d'état initial |
| `stores`       | `Array<Store>`        | Tableau d'instances de stores jods à hydrater                  |

**Quand l'utiliser :**

- Dans le fichier d'entrée client de votre app (`entry.client.tsx`)
- Après le rendu initial, pour hydrater les stores jods avec les données serveur
- Avant les interactions utilisateur qui pourraient dépendre des données réactives du store

**Exemple d'implémentation :**

```tsx
// app/entry.client.tsx
import { hydrateRoot } from "react-dom/client";
import { RemixBrowser } from "@remix-run/react";
import { rehydrateClient } from "jods/remix";
import { user } from "./jods/user.jods";
import { cart } from "./jods/cart.jods";

// Obtenir l'instantané serveur depuis window.__JODS_DATA__
// Ceci est généralement injecté par le moteur de rendu serveur
const jodsSnapshot = window.__JODS_DATA__ || {};

// Réhydrater tous les stores jods avec leurs données serveur initiales
rehydrateClient(jodsSnapshot, [user, cart]);

// Puis poursuivre avec l'hydratation Remix standard
hydrateRoot(document, <RemixBrowser />);
```

**Exemple de composant de layout racine :**

Pour rendre l'instantané serveur disponible côté client, incluez-le dans votre layout racine :

```tsx
// app/root.tsx
import { json } from "@remix-run/node";
import { Links, Meta, Outlet, Scripts, useLoaderData } from "@remix-run/react";
import { withJods } from "jods/remix";
import { user } from "./jods/user.jods";
import { cart } from "./jods/cart.jods";

// Intégrer jods à votre loader racine
export const loader = withJods([user, cart]);

export default function App() {
  const data = useLoaderData();

  return (
    <html lang="en">
      <head>
        <Meta />
        <Links />
      </head>
      <body>
        <Outlet />

        {/* Ceci rend les données jods disponibles côté client */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__JODS_DATA__ = ${JSON.stringify(
              data.__jods || {}
            )};`,
          }}
        />
        <Scripts />
      </body>
    </html>
  );
}
```

**Détails techniques :**

- La fonction `rehydrateClient` utilise `Object.assign` pour mettre à jour les propriétés du store, ce qui déclenche correctement les signaux du système réactif
- Elle gère avec élégance les instantanés manquants ou partiels, en ne mettant à jour que les stores qui ont des données correspondantes
- Ceci est essentiel pour la phase d'« hydratation » d'une application Remix, où le HTML rendu côté serveur devient interactif

## 🛠️ Fonctions utilitaires

### 📸 `getJodsSnapshot()`

Crée un instantané des stores donnés. Réservé au navigateur : lève une erreur sur le serveur, où [`withJods`](#state-on-the-server) place l'état de la requête dans les données du loader.

**Retourne :** Un objet contenant tous les états des stores par nom

**Exemple :**

```typescript
import { getJodsSnapshot } from "jods/remix";

// Dans le navigateur
const snapshot = getJodsSnapshot([user, cart]);
// => { user: {...}, cart: {...} }
```

### 🔌 `connectActionToJods(store, actionHandler)`

Relie une action Remix existante à un store jods.

**Paramètres :**

| Nom             | Type       | Description                             |
| --------------- | ---------- | --------------------------------------- |
| `store`         | `Object`   | Un store jods créé avec defineStore     |
| `actionHandler` | `Function` | Le handler d'action Remix existant      |

**Retourne :** Un nouveau handler d'action qui met à jour le store jods

**Exemple :**

```typescript
import { connectActionToJods } from "jods/remix";
import { user } from "~/jods/user.jods";

// Action existante
const existingAction = async ({ request }) => {
  const form = await request.formData();
  const updatedUser = await updateUser(form);
  return updatedUser;
};

// Relier à jods
export const action = connectActionToJods(user, existingAction);
```

### 🔒 `setJodsCacheControl(headers, options)`

Utilitaire pour définir les en-têtes de contrôle de cache des loaders de stores jods.

**Paramètres :**

| Nom                            | Type      | Description                                                 |
| ------------------------------ | --------- | ----------------------------------------------------------- |
| `headers`                      | `Headers` | L'objet headers du loader                                   |
| `options`                      | `Object`  | Options de configuration du cache                           |
| `options.maxAge`               | `number`  | Âge maximal en secondes (par défaut : 0)                    |
| `options.staleWhileRevalidate` | `number`  | Durée stale-while-revalidate en secondes (par défaut : 0)   |
| `options.private`              | `boolean` | Indique si la réponse est privée (par défaut : true)        |

**Exemple :**

```typescript
import { setJodsCacheControl } from "jods/remix";

export const products = defineStore({
  name: "products",
  // ...
  loader: async ({ request }) => {
    const headers = new Headers();

    // Définir un cache de 5 minutes
    setJodsCacheControl(headers, {
      maxAge: 300,
      staleWhileRevalidate: 600,
      private: false,
    });

    return getProducts();
  },
});
```

## 🧠 Techniques avancées

### 🔍 Accéder aux données serveur initiales via `useLoaderData()`

Bien que `useJodsStore` soit le moyen recommandé d'accéder aux données jods, vous pouvez aussi accéder aux données initiales chargées côté serveur via `useLoaderData().__jods`. Ceci est surtout utile pour le débogage et les cas spécialisés.

**Quand utiliser `useLoaderData().__jods` :**

- 🐞 Pour déboguer les différences d'état serveur/client
- 🔄 Lors de l'implémentation d'une fonctionnalité « réinitialiser aux valeurs initiales »
- 🔎 Lorsque vous avez précisément besoin de savoir quelles données ont été initialement rendues par le serveur

```tsx
import { useLoaderData } from "@remix-run/react";
import { useJodsStore } from "jods/remix";
import { user } from "~/jods/user.jods";

export default function DebugComponent() {
  // Données réactives du store qui se mettent à jour avec les soumissions/mutations
  const userData = useJodsStore(user);

  // Instantané statique des données serveur initiales (ne change jamais)
  const data = useLoaderData();
  const initialUserData = data.__jods?.user;

  // Comparer l'état actuel à l'état serveur initial
  const hasChanged =
    JSON.stringify(userData) !== JSON.stringify(initialUserData);

  return (
    <div>
      <div>État actuel : {JSON.stringify(userData)}</div>
      <div>État initial : {JSON.stringify(initialUserData)}</div>
      {hasChanged && (
        <button onClick={() => user.setState(initialUserData)}>
          Réinitialiser à l'état initial
        </button>
      )}
    </div>
  );
}
```

## 🧰 Utilitaires internes

### 🔄 `parseFormData(formData)`

Convertit un objet FormData en objet JavaScript structuré.

**Paramètres :**

| Nom        | Type       | Description                    |
| ---------- | ---------- | ------------------------------ |
| `formData` | `FormData` | L'objet FormData à analyser    |

**Retourne :** Objet JavaScript analysé

**Exemple :**

```typescript
import { parseFormData } from "jods/remix";

const form = new FormData();
form.append("user.name", "Pip Hazel");
form.append("user.email", "pip.hazel@acorn.cache");

const parsed = parseFormData(form);
// Résultat : { user: { name: "Pip Hazel", email: "pip.hazel@acorn.cache" } }
```
