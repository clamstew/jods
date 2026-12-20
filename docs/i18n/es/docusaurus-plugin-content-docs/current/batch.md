---
sidebar_position: 5
---

# 🔋 Actualizaciones por lotes

El agrupamiento por lotes te permite reunir varias actualizaciones de estado y aplazar las notificaciones a los suscriptores hasta que todos los cambios terminen. Resulta especialmente útil en transiciones de estado complejas que deben tratarse como una sola actualización atómica.

## ¿Por qué usar lotes?

- **Rendimiento**: evita rerenderizados innecesarios al notificar a los suscriptores una sola vez
- **Consistencia**: los suscriptores se notifican una vez después del lote; las lecturas de `computed()` durante el lote ven valores actuales
- **Atomicidad**: actualiza varias propiedades como una sola transacción

## 🧰 Referencia de la API

### 📦 `store.batch(fn)`

Ejecuta una función que puede hacer varias actualizaciones del store y las agrupa en una sola notificación.

**Parámetros:**

| Nombre      | Tipo       | Descripción                                                            |
| ----------- | ---------- | ---------------------------------------------------------------------- |
| `fn`        | `Function` | Una función con varias actualizaciones del store que se agrupan        |
| `batchName` | `string?`  | Nombre opcional para depuración (por defecto queda sin nombre)         |

**Devuelve:** el valor de retorno de la función proporcionada

**Ejemplo:**

```js
import { store } from "jods";

const userStore = store({
  firstName: "John",
  lastName: "Doe",
  fullName: "", // Se actualizará en el lote
  isActive: false,
});

// Varias actualizaciones como un solo lote
userStore.batch(() => {
  userStore.firstName = "Jane";
  userStore.lastName = "Smith";
  userStore.fullName = "Jane Smith";
  userStore.isActive = true;
});
```

### 📦 `store.beginBatch()` y `store.commitBatch()`

Para un control manual de las operaciones por lotes cuando necesitas iniciar un lote y confirmarlo más tarde.

**Ejemplo:**

```js
import { store } from "jods";

const cartStore = store({
  items: [],
  total: 0,
  itemCount: 0,
});

// Iniciar el lote de forma manual
cartStore.beginBatch();

// Añadir varios artículos (aún no disparan actualizaciones)
addItemsToCart(items);

// Actualizar valores derivados
updateCartTotals();

// Confirmar todos los cambios como una sola actualización
cartStore.commitBatch();
```

## Buenas prácticas

### ✅ Saca la lógica de lotes fuera de los componentes

Las operaciones por lotes suelen vivir fuera de los componentes de UI. Así la lógica del componente se mantiene limpia y centrada en la interfaz, y la lógica del store permanece junto al store.

**Patrón incorrecto:**

```jsx
function ProfileForm({ userData }) {
  const handleSubmit = (e) => {
    e.preventDefault();

    // Agrupación por lotes dentro del componente
    userStore.batch(() => {
      userStore.firstName = e.target.firstName.value;
      userStore.lastName = e.target.lastName.value;
      userStore.email = e.target.email.value;
    });
  };

  return <form onSubmit={handleSubmit}>{/* campos del formulario */}</form>;
}
```

**Patrón correcto:**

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

  return <form onSubmit={handleSubmit}>{/* campos del formulario */}</form>;
}
```

### ✅ Usa hooks personalizados para las operaciones por lotes

Crea hooks personalizados que encapsulen las operaciones por lotes para reutilizarlas en varios componentes:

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

// Uso en el componente
function ProfilePage() {
  const { updateProfile, resetProfile } = useUserActions();
  // Usa estas acciones en los manejadores de eventos
}
```

## Ejemplos

### Envío de un formulario complejo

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
    // Actualizar artículos
    cartStore.items = newItems;

    // Calcular el subtotal
    cartStore.subtotal = newItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

    // Calcular el impuesto
    cartStore.tax = cartStore.subtotal * 0.08;

    // Calcular el envío (gratis si supera 100 $)
    cartStore.shipping = cartStore.subtotal > 100 ? 0 : 10;

    // Calcular el total
    cartStore.total = cartStore.subtotal + cartStore.tax + cartStore.shipping;
  });
}

// Uso
updateCart([
  { id: 1, name: "Widget", price: 10, quantity: 2 },
  { id: 2, name: "Gadget", price: 25, quantity: 1 },
]);
```

### Proceso de varios pasos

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
    // Guardar los datos del paso actual
    const currentStepName = orderStore.steps[orderStore.currentStep];
    orderStore[currentStepName] = stepData;

    // Borrar errores anteriores
    orderStore.errors = {};

    // Actualizar el estado
    orderStore.status = "advancing";

    // Pasar al siguiente paso
    orderStore.currentStep += 1;

    // Si llegamos al final, completar el pedido
    if (orderStore.currentStep >= orderStore.steps.length) {
      orderStore.status = "complete";
    }
  });
}
```

## Lotes e integración con frameworks

Cuando usas jods con frameworks como React o Preact, los mecanismos de agrupación del propio framework funcionan junto con el agrupamiento de jods.

- **React/Preact**: estos frameworks ya agrupan las actualizaciones de estado dentro de los manejadores de eventos. El agrupamiento de jods lo complementa y garantiza que todas las actualizaciones del store se traten como un solo cambio.
- **Actualizaciones del framework frente a actualizaciones del store**: el agrupamiento del framework busca reducir los renderizados. El de jods busca mantener la consistencia del store y optimizar las notificaciones a los suscriptores.

### Ejemplo con React

```jsx
import { store } from "jods";
import { useStore } from "jods/react";

// Store con acciones
const todoStore = store({
  todos: [],
  filter: "all",
  loading: false,
});

// Acciones que usan agrupamiento por lotes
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

// Componente que usa las acciones
function TodoApp() {
  const { todos, filter, loading } = useStore(todoStore);

  const handleAddTodo = (text) => {
    addTodo(text); // Usa agrupamiento por lotes
  };

  return (
    <div>
      <TodoInput onAdd={handleAddTodo} disabled={loading} />
      <TodoList todos={todos} onToggle={toggleTodo} />
    </div>
  );
}
```

## Uso avanzado

### Manejo de errores en los lotes

Los lotes se limpian solos si ocurre un error durante la ejecución, y aplican los cambios que se produjeron antes del error:

```js
try {
  userStore.batch(() => {
    userStore.name = "New Name"; // Esta actualización se aplicará
    throw new Error("Algo salió mal");
    userStore.email = "new@example.com"; // Esta línea no se alcanzará
  });
} catch (error) {
  console.error("Error durante la actualización por lotes:", error);
  // El store tendrá name="New Name", pero email no cambiará
}
```

### Lotes anidados

Los lotes se pueden anidar. Los cambios de los lotes internos se recogen en el lote padre:

```js
userStore.batch(() => {
  userStore.firstName = "Jane";

  // Lote anidado
  userStore.batch(() => {
    userStore.lastName = "Smith";
    userStore.role = "Admin";
  });

  userStore.isActive = true;
});
// Las cuatro propiedades se actualizan en un solo lote
```
