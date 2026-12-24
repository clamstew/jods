---
sidebar_position: 3
title: Motifs d'état complexe
description: Bonnes pratiques pour gérer des structures d'état complexes dans jods
---

# Motifs d'état complexe

## Introduction

À mesure que les applications gagnent en complexité, gérer l'état devient de plus en plus difficile. Ce guide explore des motifs efficaces pour structurer et gérer un état complexe dans jods, afin de vous aider à éviter les pièges courants et à tirer parti des forces de la bibliothèque.

## Structurer un état complexe

### Organisation par domaine

Organisez votre état selon des concepts du domaine plutôt que selon des composants d'UI :

```js
import { store } from "jods";

// ✅ Organisation par domaine
const appStore = store({
  users: {
    current: null,
    list: [],
    online: [],
  },
  products: {
    items: [],
    categories: [],
    featured: [],
  },
  cart: {
    items: [],
    discounts: [],
    summary: {},
  },
  ui: {
    theme: "light",
    sidebar: "expanded",
    modals: {},
  },
});
```

Cette approche rend l'état plus facile à parcourir et plus clair conceptuellement.

### État normalisé

Pour des données relationnelles complexes, envisagez une approche normalisée :

```js
// ❌ Imbriqué et redondant
const messyStore = store({
  posts: [
    {
      id: 1,
      title: "First Post",
      author: { id: 101, name: "Alice", bio: "..." },
      comments: [
        { id: 201, text: "Great post!", author: { id: 102, name: "Bob" } },
      ],
    },
  ],
});

// ✅ Normalisé
const normalizedStore = store({
  entities: {
    users: {
      101: { id: 101, name: "Alice", bio: "..." },
      102: { id: 102, name: "Bob", bio: "..." },
    },
    posts: {
      1: { id: 1, title: "First Post", authorId: 101, commentIds: [201] },
    },
    comments: {
      201: { id: 201, text: "Great post!", authorId: 102, postId: 1 },
    },
  },
  ui: {
    currentPostId: 1,
  },
});
```

Avantages de la normalisation :

- Élimine la duplication des données
- Rend les mises à jour plus prévisibles
- Améliore les performances pour les grands jeux de données

### Tranches d'état pour les grandes applications

Pour de très grandes applications, envisagez de découper l'état en tranches logiques :

```js
import { store } from "jods";

const userStore = store({
  current: null,
  preferences: {},
  permissions: {},
  history: [],
});

const productStore = store({
  catalog: [],
  featured: [],
  filters: {},
});

const cartStore = store({
  items: [],
  shipping: {},
  payment: {},
});

// Relier les stores lorsque c'est nécessaire
userStore.subscribe(() => {
  if (userStore.current && userStore.current.cart) {
    cartStore.hydrate(userStore.current.cart);
  }
});
```

## Gérer des mises à jour d'état complexes

### Propriétés calculées pour l'état dérivé

Utilisez des propriétés calculées pour tout état qui peut être dérivé d'un autre état :

```js
import { store, computed } from "jods";

const appStore = store({
  cart: {
    items: [],
    taxRate: 0.08,
  },
});

// Ajouter des propriétés calculées pour les valeurs dérivées
appStore.cart.subtotal = computed(() => {
  return appStore.cart.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
});

appStore.cart.tax = computed(() => {
  return appStore.cart.subtotal * appStore.cart.taxRate;
});

appStore.cart.total = computed(() => {
  return appStore.cart.subtotal + appStore.cart.tax;
});
```

### Mutations d'état avec des fonctions utilitaires

Pour des mutations complexes, créez des fonctions utilitaires :

```js
function addToCart(productId, quantity = 1) {
  const product = appStore.products.items.find((p) => p.id === productId);
  if (!product) return false;

  const existingItem = appStore.cart.items.find(
    (item) => item.id === productId
  );

  if (existingItem) {
    // Mettre à jour l'article existant
    const index = appStore.cart.items.indexOf(existingItem);
    appStore.cart.items[index] = {
      ...existingItem,
      quantity: existingItem.quantity + quantity,
    };
  } else {
    // Ajouter un nouvel article
    appStore.cart.items.push({
      id: product.id,
      name: product.name,
      price: product.price,
      quantity: quantity,
    });
  }

  return true;
}
```

### Gérer les mises à jour asynchrones

Motif pour gérer les opérations asynchrones :

```js
import { store } from "jods";

const appStore = store({
  users: {
    list: [],
    loading: false,
    error: null,
  },
});

async function fetchUsers() {
  // Activer l'état de chargement
  appStore.users.loading = true;
  appStore.users.error = null;

  try {
    const response = await fetch("/api/users");
    if (!response.ok) throw new Error("Failed to fetch users");

    const data = await response.json();
    // Mettre à jour le store avec les données récupérées
    appStore.users.list = data;
    appStore.users.loading = false;
  } catch (err) {
    // Gérer l'état d'erreur
    appStore.users.error = err.message;
    appStore.users.loading = false;
  }
}
```

## Gérer les cas limites

### Objets profonds avec références circulaires

jods gère correctement les références circulaires :

```js
const teamStore = store({
  members: [],
});

// Créer une référence circulaire
const alice = { id: 1, name: "Alice" };
const bob = { id: 2, name: "Bob", manager: alice };
alice.reports = [bob];

// jods gère cela correctement
teamStore.members = [alice, bob];

// Même les instantanés fonctionnent correctement
const snapshot = teamStore.json();
// Les références circulaires sont conservées avec un marquage spécial
```

### Grandes collections

Pour de grandes collections, envisagez des stratégies de pagination ou de virtualisation :

```js
const dataStore = store({
  allItems: [], // Jeu de données complet (peut compter des milliers d'éléments)
  pagination: {
    pageSize: 20,
    currentPage: 1,
  },
  // Propriété calculée pour les éléments de la page courante
  currentPageItems: computed(() => {
    const { pageSize, currentPage } = dataStore.pagination;
    const startIndex = (currentPage - 1) * pageSize;
    return dataStore.allItems.slice(startIndex, startIndex + pageSize);
  }),
});
```

## Motifs du monde réel

### Gestion de l'état de formulaire

```js
const formStore = store({
  values: {
    username: "",
    email: "",
    password: "",
  },
  touched: {
    username: false,
    email: false,
    password: false,
  },
  errors: {},
});

// Validation calculée
formStore.errors = computed(() => {
  const errors = {};
  const { username, email, password } = formStore.values;

  if (!username) errors.username = "Username is required";
  if (!email) errors.email = "Email is required";
  else if (!/\S+@\S+\.\S+/.test(email)) errors.email = "Email is invalid";
  if (!password) errors.password = "Password is required";
  else if (password.length < 8)
    errors.password = "Password must be at least 8 characters";

  return errors;
});

formStore.isValid = computed(() => {
  return Object.keys(formStore.errors).length === 0;
});

// Fonction de mise à jour des champs
function updateField(field, value) {
  formStore.values[field] = value;
  formStore.touched[field] = true;
}
```

### État d'authentification

```js
const authStore = store({
  user: null,
  token: null,
  loading: false,
  error: null,
});

authStore.isAuthenticated = computed(() => {
  return !!authStore.token && !!authStore.user;
});

// Opérations d'authentification
async function login(credentials) {
  authStore.loading = true;
  authStore.error = null;

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credentials),
    });

    if (!response.ok) throw new Error("Login failed");

    const data = await response.json();
    authStore.user = data.user;
    authStore.token = data.token;
    localStorage.setItem("auth_token", data.token);
  } catch (err) {
    authStore.error = err.message;
  } finally {
    authStore.loading = false;
  }
}
```

## Tester un état complexe

Créer des structures d'état testables :

```js
import { store } from "jods";

// Créer une fonction fabrique pour initialiser le store de façon cohérente
function createAppStore(initialState = {}) {
  return store({
    users: { list: [], current: null },
    products: { items: [] },
    ...initialState,
  });
}

// Dans les tests
describe("App Store", () => {
  let testStore;

  beforeEach(() => {
    testStore = createAppStore({
      users: {
        list: [{ id: 1, name: "Test User" }],
      },
    });
  });

  test("should add a product to store", () => {
    const newProduct = { id: 1, name: "Test Product" };
    testStore.products.items.push(newProduct);
    expect(testStore.products.items).toContainEqual(newProduct);
  });
});
```

## Conclusion

Construire des applications complexes avec jods est simple lorsque vous suivez ces motifs. Retenez que :

1. L'organisation de l'état doit refléter votre domaine
2. Les propriétés calculées doivent prendre en charge l'état dérivé
3. L'état normalisé améliore la maintenabilité des données relationnelles
4. Les fonctions utilitaires peuvent encapsuler des transitions d'état complexes
5. Des motifs clairs pour les opérations asynchrones gardent votre code prévisible

En suivant ces recommandations, vous pouvez construire des applications robustes et maintenables, quelle que soit leur complexité, tout en tirant parti des capacités réactives de jods.

## Voir aussi

- [Bonnes pratiques de performance](./performance-best-practices.md)
- [Référence de l'API](../api-reference.md)
- [Réactivité à grain fin](../fine-grained-reactivity.md)
