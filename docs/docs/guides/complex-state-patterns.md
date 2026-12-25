---
sidebar_position: 3
title: Organize Your State
description: How to split, derive, change and test state in a larger app
---

# Organize Your State

A store is a plain object. These habits keep it easy to follow as the app grows.

## One store per subject

Give each subject its own file: `cart.js`, `user.js`, `users.js`. Import the one you need. You do not need one large store for the whole app.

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

Split a store when its parts have different lives. For example, keep what can be undone in its own store, because `history` and `sync` work on the whole store you give them.

A store can also hold another store: `const app = store({ cart, page: 1 })`. From 4.7 on, everything that reads `app.cart.items` sees a change made with `cart.items.push(…)`. But undo, save and sync `cart` itself: `history`, `persist/local` and `sync` on `app` do not notice such a change, and an undo on `app`, or loading it with `jods/persist`, puts a plain copy in place of `cart`. `json(app)` reads all of `cart` again at each call, so keep large lists in one store.

## Derive, do not copy

If a value follows from other values, use `computed()`. It updates by itself and cannot get out of step. A `computed()` can read several stores:

```js
import { computed } from "jods";
import { cart } from "./cart";
import { user } from "./user";

export const canCheckOut = computed(
  () => user.signedIn && cart.items.length > 0
);

canCheckOut(); // true or false
```

## Put changes in functions

Change the store directly, and give each change a name. Any component or test can then call it.

```js
export function addToCart(product) {
  const line = cart.items.find(item => item.id === product.id);
  if (line) line.quantity++;
  else cart.items.push({ ...product, quantity: 1 });
}
```

## One view for each page {#pages}

With more than two pages, put the views in an object instead of a chain of conditions. Each one is a function that returns `` html`…` ``:

```js
// Before
html`${nav.page === "#cart" ? cartPage() : nav.page === "#orders" ? ordersPage() : homePage()}`;
// After
const pages = { "#cart": cartPage, "#orders": ordersPage };
html`${(pages[nav.page] ?? homePage)()}`;
```

Keep the `?? homePage`. Without it, `render()` fails for an address you do not know, and the old page stays. In TypeScript, give the object the type `Record<string, typeof homePage>`.

## Load data {#load-data}

Keep the loading state next to the data. When someone switches quickly, an old answer can arrive after a newer one, so stop the old request:

```js
import { onUpdate, store } from "jods";

export const page = store({ userId: 1, user: null, loading: false, error: "" });
let request;

export async function loadUser(id) {
  request?.abort(); // Only the newest answer counts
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

// Loads now, and again when userId changes
onUpdate(page, () => loadUser(page.userId));
```

## Store each thing once

When several places refer to the same person, keep the person in one place and refer to it by id:

```js
const board = store({
  people: { 101: { name: "Alice" }, 102: { name: "Bob" } },
  tasks: [{ id: 1, text: "Collect acorns", owner: 101 }],
});

board.people[101].name = "Alicia"; // correct everywhere at once
```

The same goes for the selected or open item: keep its id, not the object. After `list.selected = list.rows[0]` one object is in two places. A change through one can leave the old value in the other, also in `json()`, `jods/persist` and `jods/sync`, and after a reload they are two objects.

```js
list.selectedId = list.rows[0].id;
const selected = computed(() => list.rows.find(row => row.id === list.selectedId));
```

## Validate a form

```js
const form = store({ email: "", password: "", sent: false });

form.errors = computed(() => ({
  email: form.email.includes("@") ? "" : "Enter an email address",
  password: form.password.length < 8 ? "Use at least 8 characters" : "",
}));
form.valid = computed(() => !form.errors.email && !form.errors.password);
```

One `computed()` can return several values, as `form.errors` does here. A component that reads one of them renders when any of them changes.

## Test it

Export a function that creates the store, so each test starts fresh:

```js
export const createCart = () => store({ items: [], taxRate: 0.08 });

test("adds a line", () => {
  const cart = createCart();
  cart.items.push({ id: 1, price: 2, quantity: 1 });
  expect(cart.items.length).toBe(1);
});
```

See also: [Which Tool When](./performance-best-practices.md) and the [API Reference](../api-reference.md).
