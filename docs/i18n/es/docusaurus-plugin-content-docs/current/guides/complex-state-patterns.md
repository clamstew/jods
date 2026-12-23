---
sidebar_position: 3
title: Organiza tu estado
description: Cómo dividir, derivar, cambiar y probar el estado en una aplicación grande
---

# Organiza tu estado

Un store es un objeto normal. Estos hábitos lo mantienen fácil de seguir cuando la aplicación crece.

## Un store por tema

Pon cada tema en su propio archivo: `cart.js`, `user.js`, `users.js`. Importa el que necesites. No hace falta un único store grande para toda la aplicación.

```js
import { computed, store } from "jods";

export const cart = store({
  items: [{ id: 1, name: "Acorn", price: 2, quantity: 3 }],
  taxRate: 0.08,
});

cart.subtotal = computed(() =>
  cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
);
cart.total = computed(() => cart.subtotal * (1 + cart.taxRate));
```

Divide un store cuando sus partes tienen vidas distintas. Por ejemplo, guarda en su propio store lo que se puede deshacer, porque `history` y `sync` trabajan con el store completo que les das.

## Deriva, no copies

Si un valor depende de otros, usa `computed()`. Se actualiza solo y no puede quedar desfasado. Un `computed()` puede leer varios stores:

```js
import { computed } from "jods";
import { cart } from "./cart";
import { user } from "./user";

export const canCheckOut = computed(
  () => user.signedIn && cart.items.length > 0
);

canCheckOut(); // true or false
```

## Pon los cambios en funciones

Cambia el store directamente y dale un nombre a cada cambio. Así cualquier componente o prueba puede llamarlo.

```js
export function addToCart(product) {
  const line = cart.items.find((item) => item.id === product.id);
  if (line) line.quantity++;
  else cart.items.push({ ...product, quantity: 1 });
}
```

## Carga datos

Guarda el estado de carga junto a los datos:

```js
export const users = store({ list: [], loading: false, error: "" });

export async function loadUsers() {
  users.loading = true;
  users.error = "";
  try {
    const response = await fetch("/api/users");
    if (!response.ok) throw new Error("Could not load users");
    users.list = await response.json();
  } catch (error) {
    users.error = error.message;
  } finally {
    users.loading = false;
  }
}
```

## Guarda cada cosa una sola vez

Cuando varios sitios se refieren a la misma persona, guárdala en un solo lugar y usa su id:

```js
const board = store({
  people: { 101: { name: "Alice" }, 102: { name: "Bob" } },
  tasks: [{ id: 1, text: "Collect acorns", owner: 101 }],
});

board.people[101].name = "Alicia"; // correct everywhere at once
```

## Valida un formulario

```js
const form = store({ email: "", password: "", sent: false });

form.errors = computed(() => ({
  email: form.email.includes("@") ? "" : "Enter an email address",
  password: form.password.length < 8 ? "Use at least 8 characters" : "",
}));
form.valid = computed(() => !form.errors.email && !form.errors.password);
```

## Pruébalo

Exporta una función que cree el store, para que cada prueba empiece de cero:

```js
export const createCart = () => store({ items: [], taxRate: 0.08 });

test("adds a line", () => {
  const cart = createCart();
  cart.items.push({ id: 1, price: 2, quantity: 1 });
  expect(cart.items.length).toBe(1);
});
```

Consulta también: [Qué herramienta usar](./performance-best-practices.md) y la [Referencia de la API](../api-reference.md).
