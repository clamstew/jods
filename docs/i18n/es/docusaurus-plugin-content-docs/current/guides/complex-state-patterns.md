---
sidebar_position: 3
title: Patrones de estado complejo
description: Mejores prácticas para gestionar estructuras de estado complejas en jods
---

# Patrones de estado complejo

## Introducción

A medida que las aplicaciones crecen en complejidad, gestionar el estado se vuelve cada vez más difícil. Esta guía recorre patrones óptimos para estructurar y gestionar estado complejo en jods, ayudándote a evitar errores habituales y a aprovechar los puntos fuertes de la biblioteca.

## Estructurar el estado complejo

### Organización por dominio

Organiza el estado según conceptos del dominio en lugar de componentes de UI:

```js
import { store } from "jods";

// ✅ Organización por dominio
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

Este enfoque hace que el estado sea más navegable y conceptualmente claro.

### Estado normalizado

Para datos relacionales complejos, considera un enfoque normalizado:

```js
// ❌ Anidado y redundante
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

// ✅ Normalizado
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

Ventajas de la normalización:

- Elimina la duplicación de datos
- Hace que las actualizaciones sean más predecibles
- Mejora el rendimiento con conjuntos de datos grandes

### Porciones de estado para aplicaciones grandes

Para aplicaciones muy grandes, considera dividir el estado en porciones lógicas:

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

// Conectar stores cuando haga falta
userStore.subscribe(() => {
  if (userStore.current && userStore.current.cart) {
    cartStore.hydrate(userStore.current.cart);
  }
});
```

## Gestionar actualizaciones de estado complejas

### Propiedades calculadas para estado derivado

Usa propiedades calculadas para cualquier estado que pueda derivarse de otro estado:

```js
import { store, computed } from "jods";

const appStore = store({
  cart: {
    items: [],
    taxRate: 0.08,
  },
});

// Añadir propiedades calculadas para valores derivados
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

### Mutaciones de estado con funciones auxiliares

Para mutaciones complejas, crea funciones auxiliares:

```js
function addToCart(productId, quantity = 1) {
  const product = appStore.products.items.find((p) => p.id === productId);
  if (!product) return false;

  const existingItem = appStore.cart.items.find(
    (item) => item.id === productId
  );

  if (existingItem) {
    // Actualizar el artículo existente
    const index = appStore.cart.items.indexOf(existingItem);
    appStore.cart.items[index] = {
      ...existingItem,
      quantity: existingItem.quantity + quantity,
    };
  } else {
    // Añadir un artículo nuevo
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

### Gestionar actualizaciones asíncronas

Patrón para gestionar operaciones asíncronas:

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
  // Activar el estado de carga
  appStore.users.loading = true;
  appStore.users.error = null;

  try {
    const response = await fetch("/api/users");
    if (!response.ok) throw new Error("Failed to fetch users");

    const data = await response.json();
    // Actualizar el store con los datos obtenidos
    appStore.users.list = data;
    appStore.users.loading = false;
  } catch (err) {
    // Gestionar el estado de error
    appStore.users.error = err.message;
    appStore.users.loading = false;
  }
}
```

## Gestionar casos límite

### Objetos profundos con referencias circulares

jods gestiona correctamente las referencias circulares:

```js
const teamStore = store({
  members: [],
});

// Crear una referencia circular
const alice = { id: 1, name: "Alice" };
const bob = { id: 2, name: "Bob", manager: alice };
alice.reports = [bob];

// jods lo gestiona correctamente
teamStore.members = [alice, bob];

// Incluso las instantáneas funcionan bien
const snapshot = teamStore.json();
// Las referencias circulares se conservan con un marcado especial
```

### Colecciones grandes

Para colecciones grandes, considera estrategias de paginación o virtualización:

```js
const dataStore = store({
  allItems: [], // Conjunto de datos completo (pueden ser miles de elementos)
  pagination: {
    pageSize: 20,
    currentPage: 1,
  },
  // Propiedad calculada para los elementos de la página actual
  currentPageItems: computed(() => {
    const { pageSize, currentPage } = dataStore.pagination;
    const startIndex = (currentPage - 1) * pageSize;
    return dataStore.allItems.slice(startIndex, startIndex + pageSize);
  }),
});
```

## Patrones del mundo real

### Gestión del estado de formularios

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

// Validación calculada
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

// Función de actualización de campos
function updateField(field, value) {
  formStore.values[field] = value;
  formStore.touched[field] = true;
}
```

### Estado de autenticación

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

// Operaciones de autenticación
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

## Probar estado complejo

Crear estructuras de estado que se puedan probar:

```js
import { store } from "jods";

// Crear una función fábrica para inicializar el store de forma consistente
function createAppStore(initialState = {}) {
  return store({
    users: { list: [], current: null },
    products: { items: [] },
    ...initialState,
  });
}

// En las pruebas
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

## Conclusión

Construir aplicaciones complejas con jods es sencillo si se siguen estos patrones. Recuerda que:

1. La organización del estado debe reflejar tu dominio
2. Las propiedades calculadas deben encargarse del estado derivado
3. El estado normalizado mejora el mantenimiento de datos relacionales
4. Las funciones auxiliares pueden encapsular transiciones de estado complejas
5. Patrones claros para operaciones asíncronas mantienen el código predecible

Si sigues estas pautas, puedes construir aplicaciones robustas y mantenibles de cualquier complejidad, aprovechando las capacidades reactivas de jods.

## Véase también

- [Mejores prácticas de rendimiento](./performance-best-practices.md)
- [Referencia de la API](../api-reference.md)
- [Reactividad de grano fino](../fine-grained-reactivity.md)
