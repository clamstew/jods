---
sidebar_position: 3
title: Migrer vers jods
description: Guide étape par étape pour migrer des loaders/actions Remix vers jods
---

# 🚀 Migrer des loaders/actions vers jods

Ce guide vous aide à migrer progressivement votre application Remix existante pour utiliser des stores jods pour la gestion d'état.

## 🛣️ Migration étape par étape

### 🔍 1. Identifier les loaders à convertir

Cherchez les loaders qui récupèrent et retournent des données qui bénéficieraient de la réactivité :

```typescript
// Avant : loader traditionnel
export const loader = async ({ request }) => {
  const user = await getUserFromDatabase();
  return json({ user });
};
```

### 🏗️ 2. Créer un store jods

```typescript
// Après : store jods
import { defineStore } from "jods/remix";
import { z } from "zod";

export const user = defineStore({
  name: "user",
  schema: z.object({
    name: z.string(),
    email: z.string().email(),
    // autres champs
  }),
  loader: async ({ request }) => {
    return await getUserFromDatabase();
  },
});

// Loader simplifié
import { withJods } from "jods/remix";
export const loader = withJods([user]);
```

### 🔄 3. Convertir les actions en handlers

```typescript
// Avant : action traditionnelle
export const action = async ({ request }) => {
  const form = await request.formData();
  const name = form.get("name");
  await updateUser({ name });
  return redirect("/profile");
};

// Après : handler jods
export const user = defineStore({
  // ...configuration existante du store
  handlers: {
    async updateProfile({ current, form }) {
      const name = form.get("name");
      await updateUser({ name });
      return { ...current, name };
    },
  },
});
```

### 🧩 4. Mettre à jour les composants

```tsx
// Avant : utilisation de useLoaderData
import { useLoaderData } from "@remix-run/react";

export default function Profile() {
  const { user } = useLoaderData<typeof loader>();

  return (
    <div>
      <h1>Hello, {user.name}</h1>
      <Form method="post">
        <input name="name" defaultValue={user.name} />
        <button type="submit">Update Profile</button>
      </Form>
    </div>
  );
}

// Après : utilisation de jods avec le hook recommandé useJods
import { useJods } from "jods/remix";
import { user } from "~/jods/user.jods";

export default function Profile() {
  const { stores, actions, loaderData } = useJods(user, ["updateProfile"]);

  return (
    <div>
      <h1>Hello, {stores.name}</h1>
      <actions.updateProfile.Form>
        <input name="name" defaultValue={stores.name} />
        <button type="submit">Update Profile</button>
      </actions.updateProfile.Form>
    </div>
  );
}
```

## 🔄 Adoption progressive avec `connectActionToJods`

Parfois vous ne pouvez pas migrer une action entière d'un coup. Utilisez `connectActionToJods` pour adopter jods progressivement :

```typescript
import { connectActionToJods } from "jods/remix";
import { user } from "~/jods/user.jods";

// Conserver votre action existante
const existingAction = async ({ request }) => {
  const form = await request.formData();
  const name = form.get("name");
  const updatedUser = await updateUser({ name });
  return updatedUser;
};

// La relier à jods
export const action = connectActionToJods(user, existingAction);
```

## ✅ Liste de contrôle de la migration

- [x] 🔍 **Identifier l'état** qui bénéficierait de la réactivité
- [x] 📝 **Définir des schémas** avec Zod pour la sécurité de types
- [x] 🏗️ **Créer des stores jods** pour chaque domaine de données
- [x] 🔄 **Convertir les loaders** pour utiliser `withJods`
- [x] 🛠️ **Migrer les actions** vers des handlers du store
- [x] 🧩 **Mettre à jour les composants** pour utiliser le hook `useJods`

## 🔀 Gestion des redirections

Lorsque vous devez rediriger après une soumission de formulaire :

```typescript
import { redirect } from "@remix-run/node";

export const user = defineStore({
  // ...
  handlers: {
    async createUser({ current, form }) {
      const user = await createUserInDb({
        name: form.get("name"),
        email: form.get("email"),
      });

      // Lever une redirection au lieu de retourner l'état
      // Remix s'en chargera
      throw redirect(`/users/${user.id}`);
    },
  },
});
```

## 🔒 Gestion de l'autorisation

Pour les routes et données protégées :

```typescript
export const protectedData = defineStore({
  name: "protectedData",
  schema: z.object({
    /* ... */
  }),
  loader: async ({ request }) => {
    // Vérifier l'authentification
    const user = await authenticateUser(request);
    if (!user) {
      throw redirect("/login");
    }

    // Obtenir les données de l'utilisateur authentifié
    return getProtectedData(user.id);
  },
});
```

## 🔄 Migrer des hooks individuels vers useJods

Si vous utilisez déjà jods avec les hooks individuels (`useJodsStore` et `useJodsForm`), voici comment migrer vers le nouveau hook unifié `useJods` :

### Avant : utilisation des hooks individuels

```tsx
import { useJodsStore, useJodsForm } from "jods/remix";
import { user } from "~/jods/user.jods";
import { useLoaderData } from "@remix-run/react";

export default function Profile() {
  // Accéder aux données du store
  const userData = useJodsStore(user);

  // Obtenir les données du loader séparément
  const loaderData = useLoaderData();

  // Accéder aux handlers de formulaire séparément
  const updateProfileForm = useJodsForm(user, "updateProfile");
  const changePasswordForm = useJodsForm(user, "changePassword");

  return (
    <div>
      <h1>{loaderData.title}</h1>
      <p>Hello, {userData.name}</p>

      <updateProfileForm.Form>
        <input name="name" defaultValue={userData.name} />
        <button type="submit">Update Profile</button>
      </updateProfileForm.Form>

      <changePasswordForm.Form>
        <input type="password" name="password" />
        <button type="submit">Change Password</button>
      </changePasswordForm.Form>
    </div>
  );
}
```

### Après : utilisation du hook unifié useJods

```tsx
import { useJods } from "jods/remix";
import { user } from "~/jods/user.jods";

export default function Profile() {
  // Tout obtenir en un seul appel de hook
  const { stores, actions, loaderData } = useJods(user, [
    "updateProfile",
    "changePassword",
  ]);

  return (
    <div>
      <h1>{loaderData.title}</h1>
      <p>Hello, {stores.name}</p>

      <actions.updateProfile.Form>
        <input name="name" defaultValue={stores.name} />
        <button type="submit">Update Profile</button>
      </actions.updateProfile.Form>

      <actions.changePassword.Form>
        <input type="password" name="password" />
        <button type="submit">Change Password</button>
      </actions.changePassword.Form>
    </div>
  );
}
```

### Avantages du hook unifié

- ✅ **Moins de code** : Moins d'imports et d'appels de hooks
- ✅ **Meilleure organisation** : Toute la fonctionnalité liée regroupée
- ✅ **Mutations directes** : Capacité de mettre à jour des propriétés directement (`stores.name = "New Name"`)
- ✅ **Accès automatique aux données du loader** : Pas besoin d'un `useLoaderData` séparé
- ✅ **Meilleure DX** : Actions organisées par nom pour une meilleure découvrabilité
