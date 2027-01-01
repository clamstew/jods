# Comparación

> jods frente a otras librerías de estado, y cuándo elegir otra

# 🧠 Comparación

jods es una abstracción de Web Components con un store real: cambias un objeto normal, y todo lo que lo lee se actualiza. También tiene deshacer, guardado y sincronización, cada uno en su propio import.

## ¿Cuál te conviene? {#which}

| Quieres | Una buena opción |
| --- | --- |
| Cambiar objetos normales, con o sin framework | jods, Valtio o MobX |
| Web Components con estado, deshacer y guardado en una sola librería | jods |
| Un store muy pequeño para React | Zustand o Jotai |
| Los valores sueltos más rápidos | Preact Signals |
| Un único camino estricto para cada cambio, y un ecosistema grande | Redux Toolkit |
| Pasos y reglas, como una compra con muchos estados | XState |
| Muchas personas escribiendo en el mismo texto o lista | [Yjs](https://yjs.dev) o [Automerge](https://automerge.org) |
| Páginas que se generan en un servidor | Tu framework, por ejemplo React Router. jods puede guardar el estado en el navegador |

jods es joven, y no es el más pequeño. Compara [los tamaños](https://jods.run/es/benchmarks.md#size) y [la velocidad](https://jods.run/es/benchmarks.md).

## Los más parecidos {#closest}

### Valtio

Con [Valtio](https://github.com/pmndrs/valtio) también cambias un objeto normal, incluso sus valores anidados. En React, `useSnapshot()` y `useJods()` solo renderizan un componente cuando cambia algo que leyó. En Preact, `useJods()` sigue la misma regla de lectura anidada.

Valtio es más pequeño. jods añade componentes, deshacer, guardado y sincronización, y [en nuestras pruebas](https://jods.run/es/benchmarks.md#store) es más rápido al copiar el estado y con valores calculados, y más lento en los cambios muy adentro y con muchos suscriptores.

### MobX

[MobX](https://github.com/mobxjs/mobx) sigue lo que usa cada lector, igual que jods. Lleva muchos años en uso, y hay más que aprender, como las acciones y cómo marcar una clase como observable. En jods necesitas `store()`, y `computed()` para los valores que dependen de otros.

### Preact Signals

Cada [Preact Signal](https://github.com/preactjs/signals) guarda un valor, que lees y escribes con `.value`. Eso es muy rápido. Con jods escribes `cart.items[0].quantity++` en un objeto normal, y él encuentra a los lectores.

### Zustand

[Zustand](https://github.com/pmndrs/zustand) es diminuto y también funciona sin React. Reemplazas el estado con `set()`, copiando lo que cambió, y eliges valores con selectores. Tiene middleware para guardar, y para viajar en el tiempo con las Redux DevTools. En jods cambias el propio objeto, y hay un import para los botones de deshacer de tu app.

### Lit

[Lit](https://lit.dev) está en la misma capa de Web Components que jods. Mira la comparación completa más abajo, con FAST Element, Hybrids, Atomico, Stencil y Lume Element. También puedes [usar un store de jods en Lit](https://jods.run/es/guides/web-components-reference.md#lit).

## Librerías de Web Components {#web-components}

jods compite de forma directa con las librerías que hacen reactivos los custom elements nativos: Lit, FAST Element, Hybrids, Atomico, Stencil, Lume Element, y otras como Web Component Base. Esas librerías hacen reactivo cada componente con sus propias propiedades o decorators. Con jods, los componentes reaccionan a un store compartido, de objeto normal y serializable en JSON, así que el estado de la app no tiene que pasar por las propiedades del elemento. El mismo store también funciona desde React y Preact.

Vue, Svelte, Solid y Angular pueden generar custom elements, pero son frameworks completos que compilan hacia ellos. No están construidos sobre la plataforma Custom Elements como lo están estas librerías.

Hay que ser justos: Lit y FAST van por delante en tamaño del ecosistema, madurez, herramientas de SSR y catálogos de componentes. Prefiérelos cuando necesites esa profundidad hoy. Prefiere jods cuando quieras un store compartido como fuente de reactividad, sin build en el camino por defecto, y el mismo estado desde React o Preact.

Los tamaños de abajo son minificados y gzip, medidos con size-limit 11 y `@size-limit/preset-small-lib` del mismo modo en que jods se mide a sí mismo. Vuelve a ejecutarlos con `node scripts/sizes/measure-wc.mjs`. Los tamaños de jods salen de `bench/sizes.json`.

| Librería | Modelo de programación | Reactividad | VDOM | Paso de build | Estado compartido | Tamaño |
| --- | --- | --- | --- | --- | --- | --- |
| jods (`store` + `jods/element` + `jods/html`) | clase + `render()` | lecturas de un `store()` compartido | no | no | store de primera clase | 7,65 kB (bench/sizes.json, jods 6.2.6) |
| jods (`store` + `jods/element` + `jods/h`) | clase + `build()` + `render()` | lecturas de un `store()` compartido | no | no | store de primera clase | 4,68 kB |
| jods (`store` + `jods/element`) | clase + `build()` + `render()` | lecturas de un `store()` compartido | no | no | store de primera clase | 4,42 kB |
| [Lit](https://lit.dev) 3.3.3 | clase + `render()` | `@state` / `static properties` | no | no para JS | trae el tuyo, o `@lit/context` | 5,75 kB, `LitElement` + `html` |
| [FAST Element](https://www.fast.design) 3.1.4 | clase + plantilla | `@observable` | no | no para JS | observables; estado reactivo opcional | 14,98 kB |
| [Hybrids](https://hybrids.js.org) 9.2.3 | objeto normal + `define` | descriptores de propiedad | no | no | `store` incluido | 10,10 kB |
| [Atomico](https://atomico.gitbook.io) 2.2.0 | función + hooks | `useProp` | sí | sí para JSX | props / hooks | 4,21 kB |
| [Stencil](https://stenciljs.com) 4.45.8 | clase + JSX, compilador | `@State` | sí | sí | `@stencil/store` opcional | 4,20 kB, contador compilado |
| [Lume Element](https://github.com/lume/element) 0.17.1 | clase + plantilla | `@attribute` / signals | no | sí para decorators | signals; ecosistema Solid | 17,88 kB con `solid-js/html` |

Cada tamaño de jods incluye un `store()` completo para la gestión de estado. Los tamaños de las otras librerías incluyen solo la base del componente y el templating o la reactividad, sin una librería de estado compartido. Hybrids tiene su propio [`store`](https://hybrids.js.org/#/store/usage.md). Su tamaño aquí cubre solo `html` y `define`, así que ese store queda fuera. Con `store` incluido el mismo método mide 16,36 kB.

Stencil es un compilador. El tamaño es un contador mínimo construido con `dist-custom-elements` y `externalRuntime: false`, medido después con el mismo método de size-limit. Deja fuera `@stencil/store`. Se muestra Lit sin decorators porque coincide con el ejemplo de JS de abajo. Con `@customElement` y `@state` el mismo método mide 6,14 kB. Lume solo, sin `solid-js/html`, mide 10,85 kB; el contador documentado importa los dos.

### El mismo contador

jods guarda el store en un archivo y cada clase de elemento en su propio archivo. Prefiere `jods/html` primero, luego `jods/h`, y después `jods/element` solo.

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

#### Lit

API de la [guía de propiedades reactivas de Lit](https://lit.dev/docs/components/properties/). El estado vive en el elemento.

```js
import { LitElement, html } from "lit";

class MyCounter extends LitElement {
  static properties = {
    count: { state: true },
  };

  constructor() {
    super();
    this.count = 0;
  }

  render() {
    return html`
      <button @click=${() => this.count++}>+</button>
      <b>${this.count}</b>
    `;
  }
}
customElements.define("my-counter", MyCounter);
```

#### FAST Element

API de [FAST Element 3](https://www.npmjs.com/package/@microsoft/fast-element): `FASTElement.define`, `observable`. El estado vive en el elemento.

```js
import { FASTElement, html, observable } from "@microsoft/fast-element";

class MyCounter extends FASTElement {
  constructor() {
    super();
    this.count = 0;
  }

  increment() {
    this.count++;
  }
}
observable(MyCounter.prototype, "count");

MyCounter.define({
  name: "my-counter",
  template: html`
    <button @click="${(x) => x.increment()}">+</button>
    <b>${(x) => x.count}</b>
  `,
});
```

#### Hybrids

API de la [vista rápida de Hybrids](https://hybrids.js.org/). El estado es una propiedad del objeto de definición.

```js
import { html, define } from "hybrids";

function increase(host) {
  host.count += 1;
}

define({
  tag: "my-counter",
  count: 0,
  render: ({ count }) => html`
    <button onclick="${increase}">+</button>
    <b>${count}</b>
  `,
});
```

#### Atomico

API de la [guía de migración de React a Atomico](https://atomico.gitbook.io/doc/guides/atomico-and-react/from-react-to-atomico). Atomico renderiza con un DOM virtual ([tipos](https://github.com/atomicojs/atomico/blob/2.2.0/types/core.d.ts#L53), [`render.js`](https://github.com/atomicojs/atomico/blob/2.2.0/src/render.js#L226)). JSX necesita un paso de build. Una llamada manual a `h()` sigue funcionando sin él. [Atomico 2](https://github.com/atomicojs/atomico/releases/tag/2.0.0) eliminó la etiqueta de plantilla `html`. El estado es una prop del componente vía `useProp`.

```jsx
import { c, useProp } from "atomico";

function counter() {
  const [count, setCount] = useProp("count");
  return (
    <host>
      <button onClick={() => setCount((n) => n + 1)}>+</button>
      <b>{count}</b>
    </host>
  );
}

counter.props = { count: { type: Number, value: 0 } };

customElements.define("my-counter", c(counter));
```

#### Stencil

API de la [documentación de `@State` de Stencil](https://stenciljs.com/docs/state). Stencil incluye un DOM virtual en runtime ([`vdom-render.ts`](https://github.com/stenciljs/core/blob/v4.45.8/src/runtime/vdom/vdom-render.ts#L1074)). Compila esto a un custom element. El estado vive en la instancia.

```tsx
import { Component, State, h } from "@stencil/core";

@Component({ tag: "my-counter", shadow: true })
export class MyCounter {
  @State() count = 0;

  render() {
    return <button onClick={() => this.count++}>{this.count}</button>;
  }
}
```

#### Lume Element

API del [README de Lume Element](https://github.com/lume/element). Hoy los decorators necesitan un paso de compilación. La reactividad viene de decorators de atributos y de plantillas de Solid.

```js
import { Element, element, numberAttribute } from "@lume/element";
import html from "solid-js/html";

@element("my-counter")
class MyCounter extends Element {
  @numberAttribute count = 0;

  template = () => html`
    <button onclick=${() => this.count++}>
      ${() => this.count}
    </button>
  `;
}
```

Para saber por qué jods elige un store compartido en lugar de propiedades por elemento, consulta [Por qué jods para Web Components](https://jods.run/es/guides/why-jods-web-components.md).

## Otros

| Librería | Cómo funciona | Frente a jods |
| --- | --- | --- |
| [Redux Toolkit](https://github.com/reduxjs/redux-toolkit) | Acciones y reducers, con Immer. Hoy es la forma habitual de usar [Redux](https://redux.js.org) | Más pasos por cada cambio, y un registro claro de todos. jods no tiene acciones |
| [Jotai](https://github.com/pmndrs/jotai) | Átomos pequeños que combinas, sobre todo para React | jods mantiene en un objeto los valores relacionados |
| [Recoil](https://github.com/facebookexperimental/Recoil) | Átomos y selectores para React | Su repositorio está archivado. No empieces una app nueva con él |
| [`useState` de React](https://react.dev) | Estado dentro de un componente | Basta para un componente. Usa un store cuando varios comparten el estado |
| [Svelte](https://svelte.dev) | Valores reactivos que ya trae el framework | En una app de Svelte, empieza con lo que trae Svelte |
| [Hookstate](https://github.com/avkonst/hookstate) | `useState`, ampliado a estado compartido y anidado | Solo para React |
| [Effector](https://github.com/effector/effector) | Eventos, stores y efectos que conectas | Más ideas que aprender, y bueno para flujos complejos |
| [XState](https://github.com/statelyai/xstate) | Máquinas de estado y actores | Resuelve otro problema. Puedes usar los dos |
| [Relay](https://github.com/facebook/relay) | Datos de un servidor GraphQL | Para datos del servidor. jods es para el estado de la página |
| [RxJS](https://github.com/ReactiveX/rxjs) | Flujos de eventos, con muchos operadores | No es un store. [`jods/stream`](https://jods.run/es/streaming.md) solo mete eventos en uno |

## Sin librería

Para un solo widget pequeño, el navegador sin nada más es más pequeño y rápido. Hemos [escrito los mismos componentes de las dos formas](https://jods.run/es/guides/web-components.md#by-hand), con los números.

¿Hay algo incorrecto o injusto aquí? [Cuéntanoslo](https://github.com/clamstew/jods/issues).
