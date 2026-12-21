---
sidebar_position: 3
---

# 📚 Ejemplos 💡 🐿️ 🦆

Aquí tienes algunos ejemplos prácticos que muestran cómo usar jods en distintos contextos.

## 🧩 Uso básico

Este ejemplo muestra las funciones núcleo de jods, incluida la creación del store, las propiedades calculadas, el seguimiento de cambios y las instantáneas JSON.

```ts
import { store, json, onUpdate, computed, diff } from "jods";

// Definir la interfaz User
interface User {
  firstName: string;
  lastName: string;
  email: string;
  notifications: {
    email: boolean;
    push: boolean;
  };
  favorites: string[];
  // No especifiques el tipo de fullName; deja que TypeScript lo infiera
}

// Crear un store de usuario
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

// Añadir una propiedad calculada
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

// Obtener una instantánea JSON
console.log("Estado inicial:", json(user));

// Crear una referencia al estado anterior
let lastState = json(user);

// Contar actualizaciones para mostrar las actualizaciones granulares
let updateCount = 0;

// Suscribirse a los cambios - onUpdate se dispara UNA VEZ por CADA cambio de propiedad
onUpdate(user, (newState, oldState) => {
  updateCount++;
  console.log(`¡Usuario actualizado! (Actualización n.º ${updateCount})`);
  console.log("Cambios:", diff(oldState, newState));
  console.log("Estado nuevo:", json(newState));

  lastState = json(user);
  console.log("Último estado:", lastState);
});

// Hacer algunos cambios - cada uno dispara un callback onUpdate distinto
user.firstName = "Pip Hazel";
user.notifications.push = true;
user.favorites.push("acorn caches");

// Mostrar el estado final
console.log(`Total de actualizaciones disparadas: ${updateCount}`);
console.log("Estado final con valores calculados:", json(user));
```

## 🧱 Web Components

Ruta recomendada para humanos: plantillas etiquetadas `jods/html` sobre `JodsElement`. Mantén la clase del elemento en su propio archivo, importa los stores de forma explícita y llama a `MyEl.define("tag")` después del cuerpo de la clase.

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

Consulta la [guía de Web Components](/guides/web-components) para `jods/h`, `jods/element` plano, listas y Shadow DOM.

## ⚛️ Integración con React

Este ejemplo muestra cómo usar jods con componentes React mediante el hook `useJods`.

```tsx
import React, { ChangeEvent } from "react";
import { store, computed } from "jods";
import { useJods } from "jods/react";

// Definir la interfaz User
interface User {
  firstName: string;
  lastName: string;
  role: string;
  isForaging: boolean;
  skills: string[];
}

// Crear un store compartido
const userStore = store<User>({
  firstName: "Pip",
  lastName: "Hazel",
  role: "Exploradora de bellotas",
  isForaging: false,
  skills: ["escalada", "almacenaje"],
});

// Añadir propiedades calculadas
userStore.fullName = computed(
  () => `${userStore.firstName} ${userStore.lastName}`
);
userStore.displayTitle = computed(
  () =>
    `${userStore.fullName}, ${
      userStore.isForaging ? "Exploradora de bellotas" : userStore.role
    }`
);

// Un componente que muestra la información del usuario
function UserProfile(): React.ReactElement {
  // Usar el hook para obtener el estado más reciente
  const user = useJods(userStore);

  return (
    <div className="user-profile">
      <h2>{user.displayTitle}</h2>

      <div className="user-skills">
        <h3>Habilidades:</h3>
        <ul>
          {user.skills.map((skill, index) => (
            <li key={index}>{skill}</li>
          ))}
        </ul>
        <button onClick={() => userStore.skills.push("forrajeo")}>
          Añadir habilidad de forrajeo
        </button>
      </div>

      <div className="user-actions">
        <button onClick={() => (userStore.isForaging = !user.isForaging)}>
          {user.isForaging ? "Pausar forrajeo" : "Ir a forrajear"}
        </button>
      </div>
    </div>
  );
}

// Un componente que edita la información del usuario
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
      <h3>Editar perfil de exploradora</h3>
      <div>
        <label>
          Nombre:
          <input
            type="text"
            value={user.firstName}
            onChange={handleFirstNameChange}
          />
        </label>
      </div>
      <div>
        <label>
          Apellido:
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

// Componente principal de la app
function App(): React.ReactElement {
  return (
    <div className="app">
      <h1>Ejemplo de JODS con React</h1>
      <UserProfile />
      <UserEditor />
    </div>
  );
}
```

## ⚡️ Integración con Preact

jods incluye soporte nativo de Preact a través de un punto de entrada dedicado. La API es idéntica a la integración con React, lo que facilita su uso en aplicaciones Preact.

```tsx
import { h } from "preact";
import { useState } from "preact/hooks";
import { store, computed } from "jods";
import { useJods } from "jods/preact";

// Definir un store de carrito
const cart = store({
  items: [],
  couponCode: "",
});

// Añadir propiedades calculadas
cart.itemCount = computed(() => cart.items.length);
cart.subtotal = computed(() =>
  cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
);
cart.discount = computed(() =>
  cart.couponCode === "SAVE20" ? cart.subtotal * 0.2 : 0
);
cart.total = computed(() => cart.subtotal - cart.discount);

// Componente de lista de productos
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
      <h2>Productos</h2>
      {products.map((product) => (
        <div key={product.id} class="product">
          <h3>{product.name}</h3>
          <p>${product.price.toFixed(2)}</p>
          <button onClick={() => addToCart(product)}>Añadir al carrito</button>
        </div>
      ))}
    </div>
  );
}

// Componente del carrito de compra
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
      <h2>Carrito de compra ({cartState.itemCount} artículos)</h2>

      {cartState.items.length === 0 ? (
        <p>Tu carrito está vacío</p>
      ) : (
        <>
          <ul>
            {cartState.items.map((item) => (
              <li key={item.id}>
                {item.name} - ${item.price.toFixed(2)} x {item.quantity}
                <button onClick={() => removeItem(item.id)}>Quitar</button>
              </li>
            ))}
          </ul>

          <div class="coupon">
            <input
              type="text"
              value={coupon}
              onInput={(e) => setCoupon(e.target.value)}
              placeholder="Código de cupón"
            />
            <button onClick={applyCoupon}>Aplicar</button>
          </div>

          <div class="summary">
            <p>Subtotal: ${cartState.subtotal.toFixed(2)}</p>
            {cartState.discount > 0 && (
              <p>Descuento: -${cartState.discount.toFixed(2)}</p>
            )}
            <p class="total">Total: ${cartState.total.toFixed(2)}</p>
          </div>
        </>
      )}
    </div>
  );
}

// Componente principal de la app
export function App() {
  return (
    <div class="app">
      <h1>Ejemplo de carrito de compra con JODS y Preact</h1>
      <div class="container">
        <ProductList />
        <ShoppingCart />
      </div>
    </div>
  );
}
```

## 👂 Usar `onUpdate` para el manejo de eventos

Este ejemplo muestra cómo usar la función `onUpdate` para seguir los cambios de estado.

```js
import { store, onUpdate } from "jods";

// Crear un store
const todoStore = store({
  items: [],
  filter: "all",
});

// Añadir una tarea al store
function addTask(title) {
  todoStore.items.push({
    id: Date.now(),
    title,
    completed: false,
  });
}

// Seguir los cambios y realizar efectos secundarios
onUpdate(todoStore, (newState) => {
  // Guardar en localStorage cada vez que cambia el estado
  localStorage.setItem("todos", JSON.stringify(newState.items));

  // También podrías sincronizar con un servidor, registrar cambios, etc.
  console.log("Estado de todos actualizado:", newState);
});

// Añadir algunas tareas
addTask("Aprender jods");
addTask("Construir una app");
```

## 💿 Integración con Remix

jods ofrece una integración de primera clase con 💿 Remix que simplifica la gestión de estado entre servidor y cliente. La integración combina loaders, actions, validación de esquema y estado reactivo en el cliente.

Consulta la sección 💿 [Integración con Remix](/remix) para ejemplos y documentación detallados, incluyendo:

- 🔄 Definir stores con carga de datos en el servidor
- ✅ Crear manejadores de formulario con validación automática
- ⚡ Implementar actualizaciones de UI optimistas
- 🛣️ Integrar con el sistema de enrutado de Remix

Para más ejemplos, visita el [repositorio de GitHub](https://github.com/clamstew/jods/tree/main/examples) 🐿️ 🦆.
