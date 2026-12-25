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

Un store también puede contener otro store: `const app = store({ cart, page: 1 })`. Desde la 4.7, todo lo que lee `app.cart.items` ve un cambio hecho con `cart.items.push(…)`. Pero deshaz, guarda y sincroniza el propio `cart`: `history`, `persist/local` y `sync` en `app` no notan ese cambio, y al deshacer en `app`, o al cargarlo con `jods/persist`, una copia normal ocupa el lugar de `cart`. `json(app)` lee todo `cart` de nuevo en cada llamada, así que guarda las listas grandes en un solo store.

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
  const line = cart.items.find(item => item.id === product.id);
  if (line) line.quantity++;
  else cart.items.push({ ...product, quantity: 1 });
}
```

## Una vista para cada página {#pages}

Con más de dos páginas, pon las vistas en un objeto en lugar de una cadena de condiciones. Cada una es una función que devuelve `` html`…` ``:

```js
// Antes
html`${nav.page === "#cart" ? cartPage() : nav.page === "#orders" ? ordersPage() : homePage()}`;
// Después
const pages = { "#cart": cartPage, "#orders": ordersPage };
html`${(pages[nav.page] ?? homePage)()}`;
```

Conserva el `?? homePage`. Sin él, `render()` falla con una dirección que no conoces, y se queda la página anterior. En TypeScript, da al objeto el tipo `Record<string, typeof homePage>`.

## Carga datos {#load-data}

Guarda el estado de carga junto a los datos. Si alguien cambia rápido, una respuesta vieja puede llegar después de una más nueva, así que detén la petición anterior:

```js
import { onUpdate, store } from "jods";

export const page = store({ userId: 1, user: null, loading: false, error: "" });
let request;

export async function loadUser(id) {
  request?.abort(); // Solo cuenta la respuesta más nueva
  const { signal } = (request = new AbortController());
  page.loading = true;
  page.error = "";
  try {
    const response = await fetch(`/api/users/${id}`, { signal });
    if (!response.ok) throw new Error("Could not load the user");
    const user = await response.json();
    if (!signal.aborted) page.user = user;
  } catch (error) {
    if (!signal.aborted) page.error = error.message;
  } finally {
    if (!signal.aborted) page.loading = false;
  }
}

// Carga ahora, y otra vez cuando cambia userId
onUpdate(page, () => loadUser(page.userId));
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

Lo mismo vale para el elemento seleccionado o abierto: guarda su id, no el objeto. Después de `list.selected = list.rows[0]`, un mismo objeto está en dos lugares. Un cambio hecho por uno puede dejar el valor antiguo en el otro, también en `json()`, `jods/persist` y `jods/sync`, y tras recargar son dos objetos.

```js
list.selectedId = list.rows[0].id;
const selected = computed(() => list.rows.find(row => row.id === list.selectedId));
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

Un `computed()` puede devolver varios valores, como hace aquí `form.errors`. Un componente que lee uno de ellos se renderiza cuando cambia cualquiera.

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
