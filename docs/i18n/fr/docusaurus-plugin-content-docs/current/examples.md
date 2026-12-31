---
sidebar_position: 3
---

# 📚 Exemples 💡 🐿️ 🦆

De petits morceaux complets à copier. Pour des apps entières, voir le [démarrage rapide](./tutorials/quickstart) et le [tutoriel du chat](./tutorials/llm-portal).

## 🧩 Utilisation de base {#-basic-usage}

```js
import { computed, json, onUpdate, store } from "jods";
import { diff } from "jods/diff";

const user = store({
  first: "Pip",
  last: "Hazel",
  tags: [],
  full: computed(() => `${user.first} ${user.last}`),
});

// S'exécute après chaque changement et compare avec l'état d'avant
let before = json(user);
onUpdate(user, () => {
  const now = json(user);
  console.log(diff(before, now)); // undefined au début
  before = now;
});

user.first = "Ash";
user.tags.push("forager");
// les deux à la fois, un instant plus tard : { first: { __old: "Pip", __new: "Ash" }, tags: …, full: … }

json(user); // { first: "Ash", last: "Hazel", tags: ["forager"], full: "Ash Hazel" }
```

## 🧱 Web Components

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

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

Les listes, les formulaires, les props et les styles sont dans le [guide Web Components](/guides/web-components).

## ⚛️ Intégration React

```tsx
import { store } from "jods";
import { useJods } from "jods/react";

const scout = store({ name: "Pip", foraging: false, skills: ["climbing"] });

export function Scout() {
  const { name, foraging, skills } = useJods(scout);
  return (
    <section>
      <input
        value={name}
        onChange={event => scout.name = event.target.value}
      />
      <button onClick={() => scout.foraging = !scout.foraging}>
        {foraging ? "Pause" : "Go foraging"}
      </button>
      <button onClick={() => scout.skills.push("caching")}>Learn</button>
      <p>{skills.join(", ")}</p>
    </section>
  );
}
```

## ⚡️ Intégration Preact

Un panier avec des valeurs calculées à partir des articles :

```jsx
import { computed, store } from "jods";
import { useJods } from "jods/preact";

const cart = store({ items: [], coupon: "" });
cart.subtotal = computed(() =>
  cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
);
cart.total = computed(() =>
  cart.coupon === "SAVE20" ? cart.subtotal * 0.8 : cart.subtotal
);

function addToCart(product) {
  const line = cart.items.find(item => item.id === product.id);
  if (line) line.quantity++;
  else cart.items.push({ ...product, quantity: 1 });
}

export function Cart({ products }) {
  const { items, coupon, total } = useJods(cart);
  return (
    <div>
      {products.map(product => (
        <button key={product.id} onClick={() => addToCart(product)}>
          Add {product.name}
        </button>
      ))}
      <ul>
        {items.map(item => (
          <li key={item.id}>
            {item.name} x {item.quantity}
          </li>
        ))}
      </ul>
      <input
        value={coupon}
        placeholder="Coupon"
        onInput={event => cart.coupon = event.currentTarget.value}
      />
      <p>Total: ${total.toFixed(2)}</p>
    </div>
  );
}
```

## 👂 Faire quelque chose après un changement

```js
import { onUpdate, store } from "jods";

const todos = store({ items: [{ id: 1, title: "Learn jods", done: false }] });

onUpdate(todos, () => {
  const left = todos.items.filter(item => !item.done).length;
  document.title = `${left} à faire`;
});

todos.items[0].done = true; // le titre dit « 0 à faire »
```

Pour enregistrer la liste, utilisez [`persist`](/guides/save-and-share), pas `onUpdate`.

## 🌍 Localisation (`jods/i18n`) {#localization-jodsi18n}

Les chaînes en ligne suffisent pour une démo rapide. Pour de vrais catalogues JSON, importez la langue de secours de façon statique et faites `import()` du reste à la demande pour que le premier bundle n'embarque pas toutes les langues. Voir [Localisation](/i18n).

```ts
import { store } from "jods";
import { i18n } from "jods/i18n";

const i18nStore = store({
  locale: "en",
  messages: {
    en: { hello: "Hello, {name}!" },
    es: { hello: "¡Hola, {name}!" },
  },
});
const t = i18n(i18nStore);

t("hello", { name: "Ada" }); // "Hello, Ada!"
i18nStore.locale = "es";
t("hello", { name: "Ada" }); // "¡Hola, Ada!"
```

Voir [Localisation](/i18n) pour les pluriels, les dates, l'argent et le chargement paresseux des JSON de langue.

## 🧭 React Router et Remix

Un brouillon qui survit à un rechargement, et un store pour plusieurs pages : [React Router et Remix](/guides/remix-react-router).

Il y a plus de code dans le [dossier d'exemples](https://github.com/clamstew/jods/tree/main/examples) sur GitHub 🐿️ 🦆.
