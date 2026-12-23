---
sidebar_position: 5
---

# 🔋 Mises à jour par lots

Le regroupement par lots rassemble plusieurs mises à jour d'état et reporte les notifications aux abonnés jusqu'à la fin du lot. Importez les fonctions utilitaires depuis le sous-chemin optionnel `jods/batch` afin que les apps qui n'utilisent jamais les lots paient 0 octet sur l'entrée principale `jods`.

## Pourquoi utiliser les lots ?

- **Performance** : les abonnés sont notifiés une seule fois après le lot
- **Cohérence** : les lectures de `computed()` pendant le lot voient des valeurs à jour
- **Atomicité** : les mises à jour de plusieurs propriétés arrivent comme une seule notification

## 🧰 Référence de l'API

### 📦 `batch(store, fn, batchName?)`

Exécute une fonction qui peut faire plusieurs mises à jour du store, et les regroupe en une seule notification.

**Paramètres :**

| Nom         | Type       | Description                                                                    |
| ----------- | ---------- | ------------------------------------------------------------------------------ |
| `store`     | `Store`    | Le store jods dont les écritures doivent fusionner                             |
| `fn`        | `Function` | Une fonction contenant plusieurs mises à jour du store à regrouper en un lot   |
| `batchName` | `string?`  | Nom optionnel à des fins de débogage (sans nom par défaut)                     |

**Retourne :** la valeur de retour de la fonction fournie

`batch()` et `beginBatch()` lèvent un `TypeError` (`batch expects a jods store root`) lorsque le premier argument n'est pas une racine de store issue de `store()`, y compris un objet simple, une primitive, `null`, `undefined` ou un proxy imbriqué.

**Exemple :**

```js
import { store } from "jods";
import { batch } from "jods/batch";

const userStore = store({
  firstName: "John",
  lastName: "Doe",
  fullName: "",
  isActive: false,
});

batch(userStore, () => {
  userStore.firstName = "Jane";
  userStore.lastName = "Smith";
  userStore.fullName = "Jane Smith";
  userStore.isActive = true;
});
```

### 📦 `beginBatch(store)` et `commitBatch()`

Contrôle manuel lorsqu'un lot doit démarrer maintenant et être validé plus tard.

**Exemple :**

```js
import { store } from "jods";
import { beginBatch, commitBatch } from "jods/batch";

const cartStore = store({
  items: [],
  total: 0,
  itemCount: 0,
});

beginBatch(cartStore);

addItemsToCart(items);
updateCartTotals();

commitBatch();
```

`isBatchActive()` indique si un lot est actuellement ouvert.

Si `fn` laisse un `beginBatch()` ouvert, les écritures suivantes sur ce store attendent son `commitBatch()`.

## Bonnes pratiques

### ✅ Sortez la logique de lots des composants

Gardez le regroupement par lots près de la logique du store, pas dans les gestionnaires d'événements de l'UI.

**Avant :**

```jsx
function ProfileForm({ userData }) {
  const handleSubmit = (e) => {
    e.preventDefault();

    batch(userStore, () => {
      userStore.firstName = e.target.firstName.value;
      userStore.lastName = e.target.lastName.value;
      userStore.email = e.target.email.value;
    });
  };

  return <form onSubmit={handleSubmit}>{/* champs du formulaire */}</form>;
}
```

**Après :**

```jsx
// userStore.js
import { batch } from "jods/batch";

export function updateUserProfile(userData) {
  batch(userStore, () => {
    userStore.firstName = userData.firstName;
    userStore.lastName = userData.lastName;
    userStore.email = userData.email;
  });
}

// ProfileForm.jsx
import { updateUserProfile } from "./userStore";

function ProfileForm() {
  const handleSubmit = (e) => {
    e.preventDefault();
    updateUserProfile({
      firstName: e.target.firstName.value,
      lastName: e.target.lastName.value,
      email: e.target.email.value,
    });
  };

  return <form onSubmit={handleSubmit}>{/* champs du formulaire */}</form>;
}
```

### ✅ Utilisez des hooks personnalisés pour les opérations par lots

```jsx
import { batch } from "jods/batch";

export function useUserActions() {
  return {
    updateProfile: (userData) => {
      batch(userStore, () => {
        userStore.firstName = userData.firstName;
        userStore.lastName = userData.lastName;
        userStore.email = userData.email;
      });
    },

    resetProfile: () => {
      batch(userStore, () => {
        userStore.firstName = "";
        userStore.lastName = "";
        userStore.email = "";
      });
    },
  };
}
```

## Exemples

### Soumission d'un formulaire complexe

```js
import { store } from "jods";
import { batch } from "jods/batch";

export const cartStore = store({
  items: [],
  subtotal: 0,
  tax: 0,
  shipping: 0,
  total: 0,
});

export function updateCart(newItems) {
  batch(cartStore, () => {
    cartStore.items = newItems;
    cartStore.subtotal = newItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );
    cartStore.tax = cartStore.subtotal * 0.08;
    cartStore.shipping = cartStore.subtotal > 100 ? 0 : 10;
    cartStore.total = cartStore.subtotal + cartStore.tax + cartStore.shipping;
  });
}
```

### Processus en plusieurs étapes

```js
import { batch } from "jods/batch";

export function advanceToNextStep(stepData) {
  batch(orderStore, () => {
    const currentStepName = orderStore.steps[orderStore.currentStep];
    orderStore[currentStepName] = stepData;
    orderStore.errors = {};
    orderStore.status = "advancing";
    orderStore.currentStep += 1;

    if (orderStore.currentStep >= orderStore.steps.length) {
      orderStore.status = "complete";
    }
  });
}
```

## Lots et intégration de frameworks

React et Preact regroupent déjà les mises à jour d'état dans les gestionnaires d'événements. Le regroupement de jods le complète en fusionnant les notifications aux abonnés du store.

### Exemple React

```jsx
import { store } from "jods";
import { batch } from "jods/batch";
import { useStore } from "jods/react";

const todoStore = store({
  todos: [],
  filter: "all",
  loading: false,
});

export function addTodo(text) {
  batch(todoStore, () => {
    todoStore.loading = true;
    todoStore.todos = [
      ...todoStore.todos,
      { id: Date.now(), text, completed: false },
    ];
    todoStore.loading = false;
  });
}

export function toggleTodo(id) {
  batch(todoStore, () => {
    todoStore.todos = todoStore.todos.map((todo) =>
      todo.id === id ? { ...todo, completed: !todo.completed } : todo
    );
  });
}
```

## Utilisation avancée

### Gestion des erreurs dans les lots

Si `fn` lève une erreur, les écritures effectuées avant l'erreur restent appliquées, la pile de lots est vidée et l'erreur est relancée :

```js
import { batch } from "jods/batch";

try {
  batch(userStore, () => {
    userStore.name = "New Name";
    throw new Error("Quelque chose s'est mal passé");
    userStore.email = "new@example.com";
  });
} catch (error) {
  console.error("Erreur pendant la mise à jour par lots :", error);
}
```

### Lots imbriqués

Les lots internes fusionnent dans le parent. Les abonnés se déclenchent une fois lorsque le lot externe se termine :

```js
import { batch } from "jods/batch";

batch(userStore, () => {
  userStore.firstName = "Jane";

  batch(userStore, () => {
    userStore.lastName = "Smith";
    userStore.role = "Admin";
  });

  userStore.isActive = true;
});
```

## Migration depuis `store.batch`

```js
// avant
userStore.batch(() => {
  userStore.name = "Ada";
});
userStore.beginBatch();
userStore.commitBatch();

// après
import { batch, beginBatch, commitBatch } from "jods/batch";
batch(userStore, () => {
  userStore.name = "Ada";
});
beginBatch(userStore);
commitBatch();
```
