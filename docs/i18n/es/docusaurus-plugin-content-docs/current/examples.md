---
sidebar_position: 3
---

# 📚 Ejemplos 💡 🐿️ 🦆

Piezas pequeñas y completas para copiar. Para apps enteras, mira la [guía rápida](./tutorials/quickstart) y el [tutorial del chat](./tutorials/llm-portal).

## 🧩 Uso básico {#-basic-usage}

```js
import { computed, json, onUpdate, store } from "jods";
import { diff } from "jods/diff";

const user = store({
  first: "Pip",
  last: "Hazel",
  tags: [],
  full: computed(() => `${user.first} ${user.last}`),
});

// Se ejecuta después de cada cambio y compara con el estado anterior
let before = json(user);
onUpdate(user, () => {
  const now = json(user);
  console.log(diff(before, now)); // undefined al principio
  before = now;
});

user.first = "Ash";
user.tags.push("forager");
// los dos a la vez, un momento después: { first: { __old: "Pip", __new: "Ash" }, tags: …, full: … }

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

Las listas, los formularios, las props y los estilos están en la [guía de Web Components](/guides/web-components).

## ⚛️ Integración con React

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

## ⚡️ Integración con Preact

Un carrito con valores que se calculan a partir de los artículos:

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

## 👂 Hacer algo después de un cambio

```js
import { onUpdate, store } from "jods";

const todos = store({ items: [{ id: 1, title: "Learn jods", done: false }] });

onUpdate(todos, () => {
  const left = todos.items.filter(item => !item.done).length;
  document.title = `${left} pendientes`;
});

todos.items[0].done = true; // el título dice "0 pendientes"
```

Para guardar la lista, usa [`persist`](/guides/save-and-share), no `onUpdate`.

## 🌍 Localización (`jods/i18n`) {#localization-jodsi18n}

Las cadenas en línea valen para una demo rápida. Con catálogos JSON reales, importa el idioma de reserva de forma estática y haz `import()` del resto bajo demanda para que el primer bundle no lleve todos los idiomas. Mira [Localización](/i18n).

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

Mira [Localización](/i18n) para plurales, fechas, dinero y la carga perezosa de JSON de idiomas.

## 🧭 React Router y Remix

Un borrador que sobrevive a una recarga, y un store para varias páginas: [React Router y Remix](/guides/remix-react-router).

Hay más código en la [carpeta de ejemplos](https://github.com/clamstew/jods/tree/main/examples) de GitHub 🐿️ 🦆.
