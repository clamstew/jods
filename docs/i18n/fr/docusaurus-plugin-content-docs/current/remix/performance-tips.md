---
sidebar_position: 4
title: Conseils de performance
description: Optimisez votre application Remix avec jods
---

# 🚀 Optimisation des performances

Ce guide fournit des conseils et des techniques pour optimiser les performances lorsque vous utilisez jods avec des applications Remix.

## 🗜️ Minimiser la taille de l'état

Gardez l'état de votre store léger pour optimiser les performances :

```typescript
export const userStore = defineStore({
  name: "user",
  schema: z.object({
    // Inclure uniquement ce dont vous avez besoin
    id: z.string(),
    name: z.string(),
    email: z.string().email(),
    // Éviter d'inclure de gros blocs de données
    // avatar: z.string(), // Ne pas inclure de grandes images encodées en base64
    // preferences: z.object({ ... }) // Séparer dans un store distinct si volumineux
  }),
  // ...
});

// Créer des stores séparés pour des données liées mais moins souvent utilisées
export const userPreferencesStore = defineStore({
  name: "userPreferences",
  schema: z.object({
    userId: z.string(),
    theme: z.enum(["light", "dark", "system"]),
    notifications: z.boolean(),
    // ... autres préférences
  }),
  // ...
});
```

## ⚡ Optimiser les valeurs calculées

Utilisez les valeurs calculées efficacement :

```typescript
export const cart = defineStore({
  name: "cart",
  schema: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        price: z.number(),
        quantity: z.number(),
      })
    ),
  }),
  // ...
});

// Définir les valeurs calculées hors du composant pour éviter de les recréer
cart.itemCount = computed(() => cart.items.length);

// Pour les calculs coûteux, ajouter de la mémorisation
cart.totalPrice = computed(() => {
  // Ceci ne se recalculera que lorsque cart.items change
  return cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
});

// Dans votre composant
function CartSummary() {
  const cartData = useJodsStore(cart);

  return (
    <div>
      <span>{cartData.itemCount} items</span>
      <span>Total: ${cartData.totalPrice.toFixed(2)}</span>
    </div>
  );
}
```

## 📦 Optimiser la taille du bundle

Découpez votre configuration jods pour minimiser la taille du bundle :

```typescript
// Au lieu d'un seul fichier volumineux avec tous les stores
// Découper en fichiers spécifiques au domaine

// user.jods.ts
export const user = defineStore({
  name: "user",
  // ...
});

// cart.jods.ts
export const cart = defineStore({
  name: "cart",
  // ...
});

// N'importer que les stores dont vous avez besoin dans chaque route
import { user } from "~/jods/user.jods";
// Pas besoin d'importer le store cart dans la route du profil utilisateur
```

## 📝 Optimiser les soumissions de formulaires

Réduisez les soumissions de formulaires inutiles :

```tsx
function ProfileForm() {
  const userData = useJodsStore(user);
  const { Form } = useJodsForm(user, "updateProfile");
  const { isSubmitting } = useJodsFetchers("user.updateProfile");

  // Suivre l'état du formulaire pour éviter les soumissions inutiles
  const [formState, setFormState] = useState({
    name: userData.name,
    email: userData.email,
  });

  // N'activer l'envoi que si les valeurs ont changé
  const hasChanges =
    formState.name !== userData.name || formState.email !== userData.email;

  return (
    <Form>
      <input
        name="name"
        value={formState.name}
        onChange={(e) => setFormState({ ...formState, name: e.target.value })}
      />
      <input
        name="email"
        value={formState.email}
        onChange={(e) => setFormState({ ...formState, email: e.target.value })}
      />
      <button type="submit" disabled={isSubmitting || !hasChanges}>
        Update Profile
      </button>
    </Form>
  );
}
```
