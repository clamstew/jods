---
title: Por qué jods para Web Components
description: Custom elements nativos, sin VDOM, sin build, y un store serializable compartido entre componentes y frameworks
---

# Por qué jods para Web Components

jods es una abstracción de Web Components con un store real. Úsalo cuando quieras custom elements nativos que sigan el estado compartido de la app, sin adoptar un framework de UI completo.

## Custom elements nativos

Un componente de jods es una subclase real de `HTMLElement`. Lo registras con `MyElement.define("my-element")`, y luego usas `<my-element>` en HTML normal, o dentro de React, Vue o Svelte. No hay un árbol de componentes propietario. El navegador es dueño del ciclo de vida del elemento.

## Sin VDOM

`jods/html` actualiza el DOM en el sitio. El foco, la selección y el texto escrito se quedan donde están mientras cambian los valores. Lit, FAST Element, Hybrids y Lume Element también se saltan el DOM virtual. Atomico y Stencil usan uno. Prefiere `jods/html` primero. Si necesitas un bundle más pequeño, usa `jods/h`, y después `jods/element` solo con `document.createElement`.

## Sin build en el camino por defecto

Importa desde `jods`, `jods/element` y `jods/html` en una página con módulos ES nativos. Los decorators y JSX son opcionales en el resto del ecosistema. jods no los exige.

## Un store serializable compartido entre componentes y frameworks

Otras librerías de Web Components hacen reactivo cada elemento con sus propias propiedades o decorators. Con jods, los componentes reaccionan a un `store()` compartido: un objeto normal del que `json()` puede tomar una copia. Varios elementos leen el mismo store sin pasar valores por atributos. El mismo objeto funciona con `useJods()` en React o Preact, así que puedes mover un componente cada vez.

```js
// stores.js
import { store } from "jods";

export const counter = store({ count: 0 });
```

```js
// my-counter.js
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { counter } from "./stores";

class MyCounter extends JodsElement {
  render() {
    return html`
      <button @click=${() => counter.count++}>+</button>
      <b>${counter.count}</b>
    `;
  }
}
MyCounter.define("my-counter");
```

## Cuándo encaja mejor otra librería

Lit y FAST Element van por delante en tamaño del ecosistema, madurez, herramientas de SSR y catálogos de componentes listos. Elígelos cuando esa profundidad importe más que un store compartido de primera clase. Elige Stencil cuando quieras un flujo centrado en el compilador y JSX. Elige Hybrids o Atomico cuando sus modelos de programación encajen con tu equipo. jods es joven. Compara tamaños y APIs en [Comparación](../comparison#web-components), y luego elige el equilibrio que quieras.
