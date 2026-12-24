---
sidebar_position: 3
title: Organiser votre état
description: Comment découper, dériver, modifier et tester l'état d'une grande application
---

# Organiser votre état

Un store est un objet ordinaire. Ces habitudes le gardent facile à suivre quand l'application grandit.

## Un store par sujet

Donnez à chaque sujet son propre fichier : `cart.js`, `user.js`, `users.js`. Importez celui dont vous avez besoin. Un seul grand store pour toute l'application n'est pas nécessaire.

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

Découpez un store quand ses parties ont des vies différentes. Par exemple, gardez dans son propre store ce qui peut être annulé, car `history` et `sync` travaillent sur le store entier que vous leur donnez.

## Dériver plutôt que copier

Si une valeur dépend d'autres valeurs, utilisez `computed()`. Elle se met à jour seule et ne peut pas se décaler. Un `computed()` peut lire plusieurs stores :

```js
import { computed } from "jods";
import { cart } from "./cart";
import { user } from "./user";

export const canCheckOut = computed(
  () => user.signedIn && cart.items.length > 0
);

canCheckOut(); // true or false
```

## Placez les changements dans des fonctions

Modifiez le store directement et donnez un nom à chaque changement. Tout composant ou test peut alors l'appeler.

```js
export function addToCart(product) {
  const line = cart.items.find((item) => item.id === product.id);
  if (line) line.quantity++;
  else cart.items.push({ ...product, quantity: 1 });
}
```

## Charger des données

Gardez l'état de chargement à côté des données :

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

## Enregistrez chaque chose une seule fois

Quand plusieurs endroits parlent de la même personne, gardez-la à un seul endroit et utilisez son identifiant :

```js
const board = store({
  people: { 101: { name: "Alice" }, 102: { name: "Bob" } },
  tasks: [{ id: 1, text: "Collect acorns", owner: 101 }],
});

board.people[101].name = "Alicia"; // correct everywhere at once
```

## Valider un formulaire

```js
const form = store({ email: "", password: "", sent: false });

form.errors = computed(() => ({
  email: form.email.includes("@") ? "" : "Enter an email address",
  password: form.password.length < 8 ? "Use at least 8 characters" : "",
}));
form.valid = computed(() => !form.errors.email && !form.errors.password);
```

## Tester

Exportez une fonction qui crée le store, pour que chaque test parte de zéro :

```js
export const createCart = () => store({ items: [], taxRate: 0.08 });

test("adds a line", () => {
  const cart = createCart();
  cart.items.push({ id: 1, price: 2, quantity: 1 });
  expect(cart.items.length).toBe(1);
});
```

Voir aussi : [Quel outil choisir](./performance-best-practices.md) et la [Référence de l'API](../api-reference.md).
