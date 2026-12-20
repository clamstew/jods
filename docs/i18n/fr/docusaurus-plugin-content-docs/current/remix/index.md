---
sidebar_position: 1
title: Aperçu de l'intégration Remix
description: Guide complet pour utiliser jods avec Remix
---

# 💿 🐿️ 🦆 Guide d'intégration Remix

## 🌟 Vue d'ensemble

L'intégration jods Remix 💿 offre un moyen fluide de gérer l'état de votre application entre serveur et client, en remplaçant les loaders et actions traditionnels par des stores réactifs.

## 🚀 Premiers pas

### 📦 Installation

```bash
pnpm install jods zod
```

### 🔌 Configuration de base

1. Créez un répertoire jods à la racine de votre app
2. Définissez vos stores avec `defineStore`
3. Utilisez le hook `useJods` dans vos composants

## 💭 Concepts clés

### 📦 Définir des stores

```typescript
// app/jods/user.jods.ts
import { defineStore } from "jods/remix";
import { j } from "jods/zod";

export const user = defineStore({
  name: "user",
  schema: j.object({
    name: j.string(),
    email: j.string().email(),
    preferences: j.object({
      theme: j.enum(["light", "dark", "system"]).default("system"),
    }),
  }),
  defaults: {
    name: "",
    email: "",
    preferences: { theme: "system" },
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
    // Charger les données utilisateur depuis la base de données
    return {
      name: "Burt Macklin",
      email: "burt.macklin@fbi.pawnee.city",
      preferences: { theme: "light" },
    };
  },
});
```

### 🛣️ Utilisation dans les routes

```tsx
// app/routes/profile.tsx
import { useJods } from "jods/remix";
import { user } from "~/jods/user.jods";

export default function Profile() {
  const { stores, actions } = useJods(user, ["updateProfile"]);

  return (
    <div>
      <h1>Profile</h1>
      <actions.updateProfile.Form>
        <div>
          <label htmlFor="name">Name</label>
          <input id="name" name="name" defaultValue={stores.name} />
        </div>
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" defaultValue={stores.email} />
        </div>
        <button type="submit">Update Profile</button>
      </actions.updateProfile.Form>
    </div>
  );
}
```

## 🔄 Mutations directes - La façon jods

L'une des fonctionnalités les plus puissantes de jods est la capacité de muter directement les propriétés de votre store :

```tsx
import { useJods } from "jods/remix";
import { user } from "~/jods/user.jods";

function ThemeToggle() {
  const { stores } = useJods(user);

  return (
    <button
      onClick={() => {
        // Mutation directe de propriété ! 🪄
        stores.preferences.theme =
          stores.preferences.theme === "dark" ? "light" : "dark";
      }}
    >
      Switch to {stores.preferences.theme === "dark" ? "Light" : "Dark"} mode
    </button>
  );
}
```

## 🔧 Utilisation avancée

### ⚡ UI optimiste

```tsx
import { useOptimisticUpdate, useJods } from "jods/remix";
import { cart } from "~/jods/cart.jods";

export function AddToCartButton({ productId, productName }) {
  const optimisticCart = useOptimisticUpdate(
    cart,
    "addItem",
    (currentCart) => ({
      items: [
        ...currentCart.items,
        { id: productId, name: productName, quantity: 1 },
      ],
    })
  );

  const { actions } = useJods(cart, ["addItem"]);

  return (
    <>
      <div className="cart-preview">
        {optimisticCart.items.length} items in cart
      </div>
      <actions.addItem.Form>
        <input type="hidden" name="productId" value={productId} />
        <button type="submit">Add to Cart</button>
      </actions.addItem.Form>
    </>
  );
}
```

### 📊 Suivre l'état de soumission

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

### 🔄 États de transition des formulaires

```tsx
import { useJodsTransition } from "jods/remix";

function FormStatus() {
  const { isPending } = useJodsTransition("user.updateProfile");

  if (isPending) {
    return <div className="status">Saving changes...</div>;
  }

  return null;
}
```

### 👴 Hooks individuels (approche historique)

Bien que `useJods` soit le moyen recommandé d'accéder aux données et actions jods, vous pouvez encore utiliser les hooks individuels pour des cas spécialisés :

```tsx
// Approche historique avec des hooks séparés
import { useJodsStore, useJodsForm } from "jods/remix";
import { user } from "~/jods/user.jods";

export default function ProfileLegacy() {
  const userData = useJodsStore(user);
  const form = useJodsForm(user, "updateProfile");

  return (
    <div>
      <h1>Profile</h1>
      <form.Form>
        <div>
          <label htmlFor="name">Name</label>
          <input id="name" name="name" defaultValue={userData.name} />
        </div>
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" defaultValue={userData.email} />
        </div>
        <button type="submit">Update Profile</button>
      </form.Form>
    </div>
  );
}
```

## ✨ Fonctionnalités clés

- **🔄 Synchronisation serveur-client** : L'état est automatiquement hydraté du serveur vers le client
- **📝 Gestion des formulaires** : Utilitaires de formulaire intégrés avec validation
- **🛡️ Sécurité de types** : Prise en charge complète de TypeScript et des schémas avec les alias `j`/`jod`
- **⚡ Mises à jour optimistes** : Gérez l'état en attente avec useJodsFetchers
- **✏️ Mutations directes** : Mettez à jour votre état naturellement avec des affectations directes de propriétés

## 🔐 Considérations de confidentialité

Lorsque vous utilisez jods avec Remix, il est important de comprendre comment les données circulent entre serveur et client :

```typescript
// app/jods/user.jods.ts
import { defineStore } from "jods/remix";
import { j } from "jods/zod";

export const user = defineStore({
  name: "user",
  schema: j.object({
    name: j.string(),
    email: j.string().email(),
    // Données sensibles qui ne doivent pas être exposées au client
    role: j.string(),
    securityKey: j.string().optional(),
  }),
  // ...
});
```

:::danger Avertissement de sécurité
Par défaut, toutes les données du store chargées sur le serveur sont hydratées vers le client. Cela signifie que toute donnée sensible de votre store sera disponible dans le JavaScript côté client.
:::

### Gestion des données sensibles

Pour protéger les informations sensibles :

1. **Propriétés uniquement serveur** : Envisagez d'utiliser un store séparé pour les données réservées au serveur
2. **Filtrage des données** : Filtrez les données sensibles avant de les retourner depuis les loaders
3. **Utiliser jods persist** (à venir dans une version future, voir l'issue #57) : Permettra de préciser quelles propriétés doivent être persistées vers le client

```typescript
// Exemple : filtrer les données sensibles dans le loader
loader: async ({ request }) => {
  const userData = await getUserData();

  // Ne pas envoyer les champs sensibles au client
  const { securityKey, internalNotes, ...safeUserData } = userData;

  return safeUserData;
};
```

## 📚 Référence de l'API

### 🔌 `useJods`

Le hook unifié recommandé pour accéder à la fois aux données du store et aux actions. [En savoir plus](/remix/useJods)

### 📦 `defineStore`

Crée un store jods avec des handlers et loaders côté serveur. [En savoir plus](/remix/api-reference#definestoreoptions)

### 🔗 `withJods`

Fonction d'ordre supérieur pour intégrer jods aux loaders et actions Remix 💿. [En savoir plus](/remix/api-reference#withjodsstores-loaderfn)

### 💧 `rehydrateClient`

Composant pour réhydrater les stores jods côté client à partir de l'état serveur. [En savoir plus](/remix/api-reference#rehydrateclientjodssnapshot-stores)

### 🏪 `useJodsStore`

Hook React pour accéder à l'état actuel d'un store jods. [En savoir plus](/remix/api-reference#usejodsstorestore)

### 📋 `useJodsForm`

Hook React pour créer des liaisons de formulaire pour une action d'un store jods. [En savoir plus](/remix/api-reference#usejodsformstore-handlername)

### 🔍 `useJodsFetchers`

Hook React pour suivre l'état de tous les fetchers d'une action spécifique d'un store jods. [En savoir plus](/remix/api-reference#usejodsfetchersactionid)

### 🚦 `useJodsTransition`

Hook React pour suivre l'état de transition des soumissions d'actions jods. [En savoir plus](/remix/api-reference#usejodstransitionactionid)

### 🚀 `useOptimisticUpdate`

Hook React pour implémenter des mises à jour d'UI optimistes avec des stores jods. [En savoir plus](/remix/api-reference#useoptimisticupdatestore-actionname-optimisticdatafn)
