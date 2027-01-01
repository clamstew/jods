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

Un store peut aussi contenir un autre store : `const app = store({ cart, page: 1 })`. Tout ce qui lit `app.cart.items` voit un changement fait avec `cart.items.push(…)`. `history(app)` et `persist(app, "app")` le voient aussi, et ce qu'ils ramènent est aussi dans `cart`. Il en va de même pour une ligne : après `ui.open = board.cards[0]`, les deux sont le même objet, et qui la lit dans un store voit un changement fait par l'autre. Si `ui` est enregistré, gardez l'`id` de la ligne : après un rechargement, chaque store a sa propre copie.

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
  const line = cart.items.find(item => item.id === product.id);
  if (line) line.quantity++;
  else cart.items.push({ ...product, quantity: 1 });
}
```

## Une vue par page {#pages}

Avec plus de deux pages, mettez les vues dans un objet. Chacune est une fonction qui renvoie `` html`…` ``, et [`nav.page` est l'adresse](../faq.md#pages) :

```js
const pages = { "#cart": cartPage, "#orders": ordersPage };

html`${(pages[nav.page] ?? homePage)()}`;
```

Gardez le `?? homePage`. Sans lui, `render()` échoue pour une adresse inconnue, et l'ancienne page reste. En TypeScript, donnez à l'objet le type `Record<string, typeof homePage>`.

## Charger des données {#load-data}

Gardez l'état de chargement à côté des données. Si quelqu'un change vite, une ancienne réponse peut arriver après une plus récente : arrêtez donc la requête précédente :

```js
import { onUpdate, store } from "jods";

export const page = store({ userId: 1, user: null, loading: false, error: "" });
let request;

export async function loadUser(id) {
  request?.abort(); // Seule la réponse la plus récente compte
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

// Charge maintenant, puis quand userId change
onUpdate(page, () => loadUser(page.userId));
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

Il en va de même pour l'élément sélectionné ou ouvert : gardez son identifiant, pas l'objet. Après `list.selected = list.rows[0]`, un même objet est à deux endroits. Un changement de l'un ne se voit dans l'autre que jusqu'à un rechargement : ce sont alors deux objets.

```js
list.selectedId = list.rows[0].id;
const selected = computed(() => list.rows.find(row => row.id === list.selectedId));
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

Un `computed()` peut renvoyer plusieurs valeurs, comme `form.errors` ici. Le rendu d'un composant qui en lit une recommence dès que l'une d'elles change.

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
