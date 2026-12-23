---
sidebar_position: 5
---

# 🔋 Actualizaciones por lotes

El agrupamiento por lotes reúne varias actualizaciones de estado y aplaza las notificaciones a los suscriptores hasta que el lote termina. Importa las funciones auxiliares desde la subruta opcional `jods/batch` para que las apps que nunca usan lotes paguen 0 bytes en la entrada principal `jods`.

## ¿Por qué usar lotes?

- **Rendimiento**: los suscriptores se notifican una sola vez después del lote
- **Consistencia**: las lecturas de `computed()` durante el lote ven valores actualizados
- **Atomicidad**: las actualizaciones de varias propiedades llegan como una sola notificación

## 🧰 Referencia de la API

### 📦 `batch(store, fn, batchName?)`

Ejecuta una función que puede hacer varias actualizaciones del store y las agrupa en una sola notificación.

**Parámetros:**

| Nombre      | Tipo       | Descripción                                                              |
| ----------- | ---------- | ------------------------------------------------------------------------ |
| `store`     | `Store`    | El store de jods cuyas escrituras deben fusionarse                       |
| `fn`        | `Function` | Una función con varias actualizaciones del store que se agrupan en un lote |
| `batchName` | `string?`  | Nombre opcional para depuración (por defecto queda sin nombre)           |

**Devuelve:** el valor de retorno de la función proporcionada

`batch()` y `beginBatch()` lanzan un `TypeError` (`batch expects a jods store root`) cuando el primer argumento no es una raíz de store de `store()`, incluidos un objeto plano, un valor primitivo, `null`, `undefined` o un proxy anidado.

**Ejemplo:**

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

### 📦 `beginBatch(store)` y `commitBatch()`

Control manual cuando un lote debe empezar ahora y confirmarse más tarde.

**Ejemplo:**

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

`isBatchActive()` indica si hay algún lote abierto en este momento.

Si `fn` deja un `beginBatch()` abierto, las escrituras posteriores en ese store esperan a su `commitBatch()`.

## Buenas prácticas

### ✅ Saca la lógica de lotes fuera de los componentes

Mantén el agrupamiento por lotes junto a la lógica del store, no dentro de los manejadores de eventos de la UI.

**Antes:**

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

  return <form onSubmit={handleSubmit}>{/* campos del formulario */}</form>;
}
```

**Después:**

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

  return <form onSubmit={handleSubmit}>{/* campos del formulario */}</form>;
}
```

### ✅ Usa hooks personalizados para las operaciones por lotes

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

## Ejemplos

### Envío de un formulario complejo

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

### Proceso de varios pasos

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

## Lotes e integración con frameworks

React y Preact ya agrupan las actualizaciones de estado dentro de los manejadores de eventos. El agrupamiento de jods lo complementa al fusionar las notificaciones a los suscriptores del store.

### Ejemplo con React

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

## Uso avanzado

### Manejo de errores en los lotes

Si `fn` lanza una excepción, las escrituras hechas antes del lanzamiento se mantienen aplicadas, la pila de lotes se limpia y el error se relanza:

```js
import { batch } from "jods/batch";

try {
  batch(userStore, () => {
    userStore.name = "New Name";
    throw new Error("Algo salió mal");
    userStore.email = "new@example.com";
  });
} catch (error) {
  console.error("Error durante la actualización por lotes:", error);
}
```

### Lotes anidados

Los lotes internos se fusionan con el padre. Los suscriptores se disparan una vez cuando termina el lote exterior:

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

## Migración desde `store.batch`

```js
// antes
userStore.batch(() => {
  userStore.name = "Ada";
});
userStore.beginBatch();
userStore.commitBatch();

// después
import { batch, beginBatch, commitBatch } from "jods/batch";
batch(userStore, () => {
  userStore.name = "Ada";
});
beginBatch(userStore);
commitBatch();
```
