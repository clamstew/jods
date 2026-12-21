---
sidebar_position: 3
---

# 📚 Exemples 💡 🐿️ 🦆

Voici quelques exemples pratiques qui montrent comment utiliser jods dans différents contextes.

## 🧩 Utilisation de base

Cet exemple montre les fonctionnalités cœur de jods, y compris la création du store, les propriétés calculées, le suivi des changements et les instantanés JSON.

```ts
import { store, json, onUpdate, computed, diff } from "jods";

// Définir l'interface User
interface User {
  firstName: string;
  lastName: string;
  email: string;
  notifications: {
    email: boolean;
    push: boolean;
  };
  favorites: string[];
  // Ne spécifiez pas le type de fullName ; laissez TypeScript l'inférer
}

// Créer un store utilisateur
const user = store<User>({
  firstName: "Pip",
  lastName: "Hazel",
  email: "pip.hazel@acorn.cache",
  notifications: {
    email: true,
    push: false,
  },
  favorites: [],
});

// Ajouter une propriété calculée
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

// Obtenir un instantané JSON
console.log("État initial :", json(user));

// Créer une référence à l'état précédent
let lastState = json(user);

// Compter les mises à jour pour montrer les mises à jour granulaires
let updateCount = 0;

// S'abonner aux changements - onUpdate se déclenche UNE FOIS pour CHAQUE changement de propriété
onUpdate(user, (newState, oldState) => {
  updateCount++;
  console.log(`Utilisateur mis à jour ! (Mise à jour n°${updateCount})`);
  console.log("Changements :", diff(oldState, newState));
  console.log("Nouvel état :", json(newState));

  lastState = json(user);
  console.log("Dernier état :", lastState);
});

// Faire quelques changements - chacun déclenche un callback onUpdate distinct
user.firstName = "Pip Hazel";
user.notifications.push = true;
user.favorites.push("acorn caches");

// Afficher l'état final
console.log(`Total des mises à jour déclenchées : ${updateCount}`);
console.log("État final avec les valeurs calculées :", json(user));
```

## 🧱 Web Components

Chemin recommandé pour les humains : modèles étiquetés `jods/html` sur `JodsElement`. Gardez la classe de l'élément dans son propre fichier, importez les stores explicitement et appelez `MyEl.define("tag")` après le corps de la classe.

```js
// counter-card.ts
import { html } from "jods/html";
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  render() {
    return html`
      <button @click=${() => counter.count--}>-</button>
      <b>${counter.count}</b>
      <button @click=${() => counter.count++}>+</button>
    `;
  }
}
XCounter.define("x-counter");
```

Voir le [guide Web Components](/guides/web-components) pour `jods/h`, `jods/element` brut, les listes et le Shadow DOM.

## ⚛️ Intégration React

Cet exemple montre comment utiliser jods avec des composants React via le hook `useJods`.

```tsx
import React, { ChangeEvent } from "react";
import { store, computed } from "jods";
import { useJods } from "jods/react";

// Définir l'interface User
interface User {
  firstName: string;
  lastName: string;
  role: string;
  isForaging: boolean;
  skills: string[];
}

// Créer un store partagé
const userStore = store<User>({
  firstName: "Pip",
  lastName: "Hazel",
  role: "Éclaireuse des glands",
  isForaging: false,
  skills: ["escalade", "mise en réserve"],
});

// Ajouter des propriétés calculées
userStore.fullName = computed(
  () => `${userStore.firstName} ${userStore.lastName}`
);
userStore.displayTitle = computed(
  () =>
    `${userStore.fullName}, ${
      userStore.isForaging ? "Éclaireuse des glands" : userStore.role
    }`
);

// Un composant qui affiche les infos utilisateur
function UserProfile(): React.ReactElement {
  // Utiliser le hook pour obtenir l'état le plus récent
  const user = useJods(userStore);

  return (
    <div className="user-profile">
      <h2>{user.displayTitle}</h2>

      <div className="user-skills">
        <h3>Compétences :</h3>
        <ul>
          {user.skills.map((skill, index) => (
            <li key={index}>{skill}</li>
          ))}
        </ul>
        <button onClick={() => userStore.skills.push("butinage")}>
          Ajouter la compétence de butinage
        </button>
      </div>

      <div className="user-actions">
        <button onClick={() => (userStore.isForaging = !user.isForaging)}>
          {user.isForaging ? "Mettre en pause le butinage" : "Partir butiner"}
        </button>
      </div>
    </div>
  );
}

// Un composant qui édite les infos utilisateur
function UserEditor(): React.ReactElement {
  const user = useJods(userStore);

  const handleFirstNameChange = (e: ChangeEvent<HTMLInputElement>): void => {
    userStore.firstName = e.target.value;
  };

  const handleLastNameChange = (e: ChangeEvent<HTMLInputElement>): void => {
    userStore.lastName = e.target.value;
  };

  return (
    <div className="user-editor">
      <h3>Modifier le profil d'éclaireuse</h3>
      <div>
        <label>
          Prénom :
          <input
            type="text"
            value={user.firstName}
            onChange={handleFirstNameChange}
          />
        </label>
      </div>
      <div>
        <label>
          Nom :
          <input
            type="text"
            value={user.lastName}
            onChange={handleLastNameChange}
          />
        </label>
      </div>
    </div>
  );
}

// Composant principal de l'app
function App(): React.ReactElement {
  return (
    <div className="app">
      <h1>Exemple JODS React</h1>
      <UserProfile />
      <UserEditor />
    </div>
  );
}
```

## ⚡️ Intégration Preact

jods inclut une prise en charge native de Preact via un point d'entrée dédié. L'API est identique à l'intégration React, ce qui facilite l'usage dans les applications Preact.

```tsx
import { h } from "preact";
import { useState } from "preact/hooks";
import { store, computed } from "jods";
import { useJods } from "jods/preact";

// Définir un store de panier
const cart = store({
  items: [],
  couponCode: "",
});

// Ajouter des propriétés calculées
cart.itemCount = computed(() => cart.items.length);
cart.subtotal = computed(() =>
  cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
);
cart.discount = computed(() =>
  cart.couponCode === "SAVE20" ? cart.subtotal * 0.2 : 0
);
cart.total = computed(() => cart.subtotal - cart.discount);

// Composant de liste de produits
function ProductList() {
  const products = [
    { id: 1, name: "Widget", price: 9.99 },
    { id: 2, name: "Gadget", price: 14.99 },
    { id: 3, name: "Doohickey", price: 19.99 },
  ];

  function addToCart(product) {
    const existingItem = cart.items.find((item) => item.id === product.id);

    if (existingItem) {
      existingItem.quantity += 1;
    } else {
      cart.items.push({
        id: product.id,
        name: product.name,
        price: product.price,
        quantity: 1,
      });
    }
  }

  return (
    <div class="products">
      <h2>Produits</h2>
      {products.map((product) => (
        <div key={product.id} class="product">
          <h3>{product.name}</h3>
          <p>${product.price.toFixed(2)}</p>
          <button onClick={() => addToCart(product)}>Ajouter au panier</button>
        </div>
      ))}
    </div>
  );
}

// Composant du panier
function ShoppingCart() {
  const cartState = useJods(cart);
  const [coupon, setCoupon] = useState("");

  function applyCoupon() {
    cart.couponCode = coupon;
  }

  function removeItem(itemId) {
    cart.items = cart.items.filter((item) => item.id !== itemId);
  }

  return (
    <div class="cart">
      <h2>Panier ({cartState.itemCount} articles)</h2>

      {cartState.items.length === 0 ? (
        <p>Votre panier est vide</p>
      ) : (
        <>
          <ul>
            {cartState.items.map((item) => (
              <li key={item.id}>
                {item.name} - ${item.price.toFixed(2)} x {item.quantity}
                <button onClick={() => removeItem(item.id)}>Retirer</button>
              </li>
            ))}
          </ul>

          <div class="coupon">
            <input
              type="text"
              value={coupon}
              onInput={(e) => setCoupon(e.target.value)}
              placeholder="Code promo"
            />
            <button onClick={applyCoupon}>Appliquer</button>
          </div>

          <div class="summary">
            <p>Sous-total : ${cartState.subtotal.toFixed(2)}</p>
            {cartState.discount > 0 && (
              <p>Remise : -${cartState.discount.toFixed(2)}</p>
            )}
            <p class="total">Total : ${cartState.total.toFixed(2)}</p>
          </div>
        </>
      )}
    </div>
  );
}

// Composant principal de l'app
export function App() {
  return (
    <div class="app">
      <h1>Exemple de panier JODS Preact</h1>
      <div class="container">
        <ProductList />
        <ShoppingCart />
      </div>
    </div>
  );
}
```

## 👂 Utiliser `onUpdate` pour la gestion d'événements

Cet exemple montre comment utiliser la fonction `onUpdate` pour suivre les changements d'état.

```js
import { store, onUpdate } from "jods";

// Créer un store
const todoStore = store({
  items: [],
  filter: "all",
});

// Ajouter une tâche au store
function addTask(title) {
  todoStore.items.push({
    id: Date.now(),
    title,
    completed: false,
  });
}

// Suivre les changements et effectuer des effets de bord
onUpdate(todoStore, (newState) => {
  // Enregistrer dans localStorage chaque fois que l'état change
  localStorage.setItem("todos", JSON.stringify(newState.items));

  // Vous pourriez aussi synchroniser avec un serveur, journaliser les changements, etc.
  console.log("État des todos mis à jour :", newState);
});

// Ajouter quelques tâches
addTask("Apprendre jods");
addTask("Construire une app");
```

## 💿 Intégration Remix

jods fournit une intégration de premier rang avec 💿 Remix qui simplifie la gestion d'état entre serveur et client. L'intégration combine loaders, actions, validation de schéma et état réactif côté client.

Consultez la section 💿 [Intégration Remix](/remix) pour des exemples et une documentation détaillés, notamment :

- 🔄 Définir des stores avec chargement de données côté serveur
- ✅ Créer des gestionnaires de formulaires avec validation automatique
- ⚡ Mettre en œuvre des mises à jour UI optimistes
- 🛣️ S'intégrer au système de routage de Remix

Pour plus d'exemples, consultez le [dépôt GitHub](https://github.com/clamstew/jods/tree/main/examples) 🐿️ 🦆.
