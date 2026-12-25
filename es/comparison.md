# Comparación

> jods frente a otras librerías de estado, y cuándo elegir otra

# 🧠 Comparación

jods es un store para el navegador: cambias un objeto normal, y todo lo que lo lee se actualiza. También tiene componentes, deshacer, guardado y sincronización, cada uno en su propio import.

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

Con [Valtio](https://github.com/pmndrs/valtio) también cambias un objeto normal, incluso sus valores anidados. En React, `useSnapshot()` solo renderiza un componente cuando cambia algo que leyó. `useJods()` renderiza con cada cambio del store, así que ahí conviene tener stores pequeños.

Valtio es más pequeño. jods añade componentes, deshacer, guardado y sincronización, y [en nuestras pruebas](https://jods.run/es/benchmarks.md#store) es más rápido al copiar el estado y con valores calculados, y más lento en los cambios muy adentro y con muchos suscriptores.

### MobX

[MobX](https://github.com/mobxjs/mobx) sigue lo que usa cada lector, igual que jods. Lleva muchos años en uso, y hay más que aprender, como las acciones y cómo marcar una clase como observable. En jods necesitas `store()`, y `computed()` para los valores que dependen de otros.

### Preact Signals

Cada [Preact Signal](https://github.com/preactjs/signals) guarda un valor, que lees y escribes con `.value`. Eso es muy rápido. Con jods escribes `cart.items[0].quantity++` en un objeto normal, y él encuentra a los lectores.

### Zustand

[Zustand](https://github.com/pmndrs/zustand) es diminuto y también funciona sin React. Reemplazas el estado con `set()`, copiando lo que cambió, y eliges valores con selectores. Tiene middleware para guardar, y para viajar en el tiempo con las Redux DevTools. En jods cambias el propio objeto, y hay un import para los botones de deshacer de tu app.

### Lit

[Lit](https://lit.dev) sirve para crear componentes, como `jods/element` con `jods/html`, y las plantillas se parecen. Lit es más pequeño, puede reflejar propiedades en atributos, y tiene un paquete experimental para renderizar en un servidor. En Lit indicas cada propiedad que provoca un render, y traes tu propio store para el estado compartido. En jods, los componentes siguen cualquier store que leen. También puedes [usar un store de jods en Lit](https://jods.run/es/guides/web-components-reference.md#lit).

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
