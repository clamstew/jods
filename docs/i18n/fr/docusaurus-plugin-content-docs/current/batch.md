---
sidebar_position: 5
---

# 🔋 Mises à jour par lots

Le regroupement par lots permet de rassembler plusieurs mises à jour d'état et de reporter les notifications aux abonnés jusqu'à ce que tous les changements soient terminés. C'est particulièrement utile pour des transitions d'état complexes qui doivent être traitées comme une seule mise à jour atomique.

## Pourquoi utiliser les lots ?

- **Performance** : évite les re-rendus inutiles en ne notifiant les abonnés qu'une seule fois
- **Cohérence** : les abonnés sont notifiés une fois après le lot ; les lectures de `computed()` pendant le lot voient des valeurs à jour
- **Atomicité** : met à jour plusieurs propriétés comme une seule transaction

## 🧰 Référence de l'API

### 📦 `store.batch(fn)`

Exécute une fonction qui peut faire plusieurs mises à jour du store, et les regroupe en une seule notification.

**Paramètres :**

| Nom         | Type       | Description                                                                  |
| ----------- | ---------- | ---------------------------------------------------------------------------- |
| `fn`        | `Function` | Une fonction contenant plusieurs mises à jour du store à regrouper           |
| `batchName` | `string?`  | Nom optionnel à des fins de débogage (sans nom par défaut)                   |

**Retourne :** la valeur de retour de la fonction fournie

**Exemple :**

```js
import { store } from "jods";

const userStore = store({
  firstName: "John",
  lastName: "Doe",
  fullName: "", // Sera mis à jour dans le lot
  isActive: false,
});

// Plusieurs mises à jour comme un seul lot
userStore.batch(() => {
  userStore.firstName = "Jane";
  userStore.lastName = "Smith";
  userStore.fullName = "Jane Smith";
  userStore.isActive = true;
});
```

### 📦 `store.beginBatch()` et `store.commitBatch()`

Pour un contrôle manuel des opérations par lots, quand vous devez démarrer un lot et le valider plus tard.

**Exemple :**

```js
import { store } from "jods";

const cartStore = store({
  items: [],
  total: 0,
  itemCount: 0,
});

// Démarrer le lot manuellement
cartStore.beginBatch();

// Ajouter plusieurs articles (ils ne déclenchent pas encore de mises à jour)
addItemsToCart(items);

// Mettre à jour les valeurs dérivées
updateCartTotals();

// Valider tous les changements comme une seule mise à jour
cartStore.commitBatch();
```

## Bonnes pratiques

### ✅ Sortez la logique de lots des composants

Les opérations par lots devraient en général vivre hors des composants d'UI. La logique du composant reste ainsi propre et centrée sur l'interface, tandis que la logique du store reste auprès du store.

**Mauvais motif :**

```jsx
function ProfileForm({ userData }) {
  const handleSubmit = (e) => {
    e.preventDefault();

    // Regroupement par lots dans le composant
    userStore.batch(() => {
      userStore.firstName = e.target.firstName.value;
      userStore.lastName = e.target.lastName.value;
      userStore.email = e.target.email.value;
    });
  };

  return <form onSubmit={handleSubmit}>{/* champs du formulaire */}</form>;
}
```

**Bon motif :**

```jsx
// userStore.js
export function updateUserProfile(userData) {
  userStore.batch(() => {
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

Créez des hooks personnalisés qui encapsulent les opérations par lots, pour les réutiliser dans plusieurs composants :

```jsx
// useUserActions.js
export function useUserActions() {
  return {
    updateProfile: (userData) => {
      userStore.batch(() => {
        userStore.firstName = userData.firstName;
        userStore.lastName = userData.lastName;
        userStore.email = userData.email;
      });
    },

    resetProfile: () => {
      userStore.batch(() => {
        userStore.firstName = "";
        userStore.lastName = "";
        userStore.email = "";
      });
    },
  };
}

// Utilisation dans un composant
function ProfilePage() {
  const { updateProfile, resetProfile } = useUserActions();
  // Utilisez ces actions dans les gestionnaires d'événements
}
```

## Exemples

### Soumission d'un formulaire complexe

```js
// cartStore.js
export const cartStore = store({
  items: [],
  subtotal: 0,
  tax: 0,
  shipping: 0,
  total: 0,
});

export function updateCart(newItems) {
  cartStore.batch(() => {
    // Mettre à jour les articles
    cartStore.items = newItems;

    // Calculer le sous-total
    cartStore.subtotal = newItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    // Calculer la taxe
    cartStore.tax = cartStore.subtotal * 0.08;

    // Calculer la livraison (gratuite au-delà de 100 $)
    cartStore.shipping = cartStore.subtotal > 100 ? 0 : 10;

    // Calculer le total
    cartStore.total = cartStore.subtotal + cartStore.tax + cartStore.shipping;
  });
}

// Utilisation
updateCart([
  { id: 1, name: "Widget", price: 10, quantity: 2 },
  { id: 2, name: "Gadget", price: 25, quantity: 1 },
]);
```

### Processus en plusieurs étapes

```js
// orderStore.js
export const orderStore = store({
  status: "idle",
  currentStep: 0,
  steps: ["cart", "shipping", "payment", "confirmation"],
  shipping: {},
  payment: {},
  errors: {},
});

export function advanceToNextStep(stepData) {
  orderStore.batch(() => {
    // Enregistrer les données de l'étape en cours
    const currentStepName = orderStore.steps[orderStore.currentStep];
    orderStore[currentStepName] = stepData;

    // Effacer les erreurs précédentes
    orderStore.errors = {};

    // Mettre à jour le statut
    orderStore.status = "advancing";

    // Passer à l'étape suivante
    orderStore.currentStep += 1;

    // Si nous sommes arrivés à la fin, terminer la commande
    if (orderStore.currentStep >= orderStore.steps.length) {
      orderStore.status = "complete";
    }
  });
}
```

## Lots et intégration de frameworks

Quand vous utilisez jods avec des frameworks comme React ou Preact, les mécanismes de regroupement du framework lui-même fonctionnent aux côtés du regroupement de jods.

- **React/Preact** : ces frameworks regroupent déjà les mises à jour d'état dans les gestionnaires d'événements. Le regroupement de jods le complète en garantissant que toutes les mises à jour du store sont traitées comme un seul changement.
- **Mises à jour du framework et mises à jour du store** : le regroupement du framework vise à réduire les rendus. Celui de jods vise à assurer la cohérence du store et à optimiser les notifications aux abonnés.

### Exemple React

```jsx
import { store } from "jods";
import { useStore } from "jods/react";

// Store avec des actions
const todoStore = store({
  todos: [],
  filter: "all",
  loading: false,
});

// Actions qui utilisent le regroupement par lots
export function addTodo(text) {
  todoStore.batch(() => {
    todoStore.loading = true;
    todoStore.todos = [
      ...todoStore.todos,
      { id: Date.now(), text, completed: false },
    ];
    todoStore.loading = false;
  });
}

export function toggleTodo(id) {
  todoStore.batch(() => {
    todoStore.todos = todoStore.todos.map((todo) =>
      todo.id === id ? { ...todo, completed: !todo.completed } : todo
    );
  });
}

// Composant qui utilise les actions
function TodoApp() {
  const { todos, filter, loading } = useStore(todoStore);

  const handleAddTodo = (text) => {
    addTodo(text); // Utilise le regroupement par lots
  };

  return (
    <div>
      <TodoInput onAdd={handleAddTodo} disabled={loading} />
      <TodoList todos={todos} onToggle={toggleTodo} />
    </div>
  );
}
```

## Utilisation avancée

### Gestion des erreurs dans les lots

Les lots se nettoient automatiquement si une erreur survient pendant l'exécution, et appliquent les changements survenus avant l'erreur :

```js
try {
  userStore.batch(() => {
    userStore.name = "New Name"; // Cette mise à jour sera appliquée
    throw new Error("Quelque chose s'est mal passé");
    userStore.email = "new@example.com"; // Cette ligne ne sera pas atteinte
  });
} catch (error) {
  console.error("Erreur pendant la mise à jour par lots :", error);
  // Le store aura name="New Name", mais email ne changera pas
}
```

### Lots imbriqués

Les lots peuvent être imbriqués. Les changements des lots internes sont collectés dans le lot parent :

```js
userStore.batch(() => {
  userStore.firstName = "Jane";

  // Lot imbriqué
  userStore.batch(() => {
    userStore.lastName = "Smith";
    userStore.role = "Admin";
  });

  userStore.isActive = true;
});
// Les quatre propriétés sont mises à jour dans un seul lot
```
