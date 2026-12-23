---
sidebar_position: 5
---

# 🔋 Batch Updates

Batching groups multiple state updates and defers subscriber notifications until the batch ends. Import the helpers from optional `jods/batch` so apps that never batch pay 0 bytes on the main `jods` entry.

## Why Use Batching?

- **Performance**: Subscribers are notified once after the batch
- **Consistency**: `computed()` reads during the batch see fresh values
- **Atomicity**: Updates to multiple properties land as a single notification

A batch that writes only top-level keys costs the same on small and large stores. The first nested write in a batch (such as `cart.items[0].qty = 2` or `cart.items.push(item)`) copies the previous state of the whole store so subscribers get a correct previous snapshot. `JodsElement`, `useJods`, and debounced `persist` already combine several writes without `batch()`.

## 🧰 API Reference

### 📦 `batch(store, fn, batchName?)`

Runs a function that can make multiple store updates, batching them into a single notification.

**Parameters:**

| Name        | Type       | Description                                                |
| ----------- | ---------- | ---------------------------------------------------------- |
| `store`     | `Store`    | The jods store whose writes should coalesce                |
| `fn`        | `Function` | A function containing multiple store updates to be batched |
| `batchName` | `string?`  | Optional name for debugging purposes (defaults to unnamed) |

**Returns:** The return value of the provided function

`batch()` and `beginBatch()` throw a `TypeError` (`batch expects a jods store root`) when the first argument is not a store root from `store()`, including a plain object, primitive, `null`, `undefined`, or nested proxy.

**Example:**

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

### 📦 `beginBatch(store)` and `commitBatch()`

Manual control when a batch must start now and commit later.

**Example:**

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

`isBatchActive()` reports whether any batch is currently open.

Each store keeps its own batch frames. Batching one store does not defer writes or nested array flushes on a different store. If a nested `batch()` throws, only that nested batch unwinds; an outer batch that catches the error still commits, and batches on other stores stay open. If `fn` leaves a `beginBatch()` open, later writes to that store wait for its `commitBatch()`.

## Best Practices

### ✅ Move Batch Logic Outside Components

Keep batching next to store logic, not inside UI event handlers.

**Before:**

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

  return <form onSubmit={handleSubmit}>{/* form fields */}</form>;
}
```

**After:**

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

  return <form onSubmit={handleSubmit}>{/* form fields */}</form>;
}
```

### ✅ Use Custom Hooks for Batched Operations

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

## Examples

### Complex Form Submission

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

### Multi-Step Process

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

## Batching and Framework Integration

React and Preact already batch state updates within event handlers. jods batching complements that by coalescing store subscriber notifications.

### React Example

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

## Advanced Usage

### Error Handling in Batches

If `fn` throws, writes made before the throw stay applied, only that batch's frames unwind, and the error is rethrown. An outer batch that catches a nested throw still commits, and batches on other stores stay open:

```js
import { batch } from "jods/batch";

try {
  batch(userStore, () => {
    userStore.name = "New Name";
    throw new Error("Something went wrong");
    userStore.email = "new@example.com";
  });
} catch (error) {
  console.error("Error during batch update:", error);
}
```

### Nested Batches

Inner batches merge into the parent. Subscribers fire once when the outer batch ends:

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

## Migrating from `store.batch`

```js
// before
userStore.batch(() => {
  userStore.name = "Ada";
});
userStore.beginBatch();
userStore.commitBatch();

// after
import { batch, beginBatch, commitBatch } from "jods/batch";
batch(userStore, () => {
  userStore.name = "Ada";
});
beginBatch(userStore);
commitBatch();
```
