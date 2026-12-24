---
title: Comparación
description: Cómo se compara jods con otras bibliotecas de gestión de estado y reactividad
---

# 🧠 Comparación de bibliotecas de gestión de estado

Este documento compara jods con una gama de bibliotecas de gestión de estado y reactividad del ecosistema React y del JS en general. Cada entrada incluye una breve descripción, enlaces a su repositorio de GitHub, documentación oficial y paquete npm, y un análisis de cómo se alinea o se aleja de los objetivos de jods:

- 🪄 Stores reactivos declarativos y portables
- 🧵 Reactividad de grano fino impulsada por proxies (proxies + señales)
- 🧱 Núcleo independiente de frameworks que puede alimentar React, Preact, Remix o web components
- 🌐 Instantáneas JSON amigables con SSR y soporte de hidratación
- 📡 Primitivas de streaming y sync para flujos de datos del mundo real
- 🛠️ Ergonomía para desarrolladores y DX

La superficie núcleo de jods hoy incluye `store`, `computed`, `json`, `diff`, actualizaciones de grano fino basadas en señales, más `jods/batch` opcional, `jods/history` para depuración con viaje en el tiempo, y ayudas de transporte como `jods/stream` (y `sync` / `persist` cuando los necesitas).

---

## 🟥 Redux

- GitHub: [reduxjs/redux](https://github.com/reduxjs/redux)
- Docs: [redux.js.org](https://redux.js.org)
- npm: [redux](https://www.npmjs.com/package/redux)

**Descripción:** Contenedor de estado predecible para apps JavaScript. Un store global, actualizaciones mediante acciones y reductores. Popular, potente y con mucho boilerplate. 💼

**Análisis competitivo:**
Redux está probado en producción y es capaz de SSR, pero no es reactivo (sin proxies), no trae integración de formularios y exige mucho pegamento manual. jods busca hacer más con menos: stores proxy mutables, `json()` / `diff()` / `computed()` integrados y menos ceremonia.

---

## 🧰 Redux Toolkit

- GitHub: [reduxjs/redux-toolkit](https://github.com/reduxjs/redux-toolkit)
- Docs: [redux-toolkit.js.org](https://redux-toolkit.js.org)
- npm: [@reduxjs/toolkit](https://www.npmjs.com/package/@reduxjs/toolkit)

**Descripción:** La forma oficial y recomendada de usar Redux. Incluye `createSlice`, Immer, thunks y más. 🚀

**Análisis competitivo:**
Mejor DX que Redux vanilla, pero sigue sin ser reactivo por proxies ni impulsado por señales. El estado son datos simples, y lo cambias en reducers. jods te deja cambiar el store desde cualquier sitio, y tiene `diff()`.

---

## 🚦 Relay

- GitHub: [facebook/relay](https://github.com/facebook/relay)
- Docs: [relay.dev](https://relay.dev)
- npm: [react-relay](https://www.npmjs.com/package/react-relay)

**Descripción:** Capa de datos GraphQL-first para React. Declarativa, con mucha caché y muy acoplada a GraphQL. 🧬

**Análisis competitivo:**
Relay es excelente para GraphQL, pero no cubre el estado local general, la sincronización de formularios ni loaders/actions que no sean GraphQL. jods es más de propósito general: un store reactivo que puedes conectar a la capa de datos que ya tengas.

---

## 🦋 Zustand

- GitHub: [pmndrs/zustand](https://github.com/pmndrs/zustand)
- Docs: [Primeros pasos](https://docs.pmnd.rs/zustand/getting-started/introduction)
- npm: [zustand](https://www.npmjs.com/package/zustand)

**Descripción:** Estado global mínimo con hooks. Muy simple, sin boilerplate. 🪶

**Análisis competitivo:**
Gran DX, rerenderizados eficientes, y también funciona sin React. `getState()` da datos simples, y el middleware `devtools` añade viajes en el tiempo con la extensión Redux DevTools. No incluye diff, deshacer dentro de tu aplicación ni streaming. jods sí, y es más grande.

---

## 🔮 MobX

- GitHub: [mobxjs/mobx](https://github.com/mobxjs/mobx)
- Docs: [mobx.js.org](https://mobx.js.org)
- npm: [mobx](https://www.npmjs.com/package/mobx)

**Descripción:** Estado reactivo mediante observables y valores calculados. Reactividad transparente. 🧼

**Análisis competitivo:**
Basado en proxies como jods, pero más pesado y más "mágico". jods mantiene una API más pequeña (`store`, `computed`, `json`, `diff`, más `jods/batch` opcional) y combina proxies con un runtime de señales explícito para actualizaciones de grano fino.

---

## 🎭 XState

- GitHub: [statelyai/xstate](https://github.com/statelyai/xstate)
- Docs: [xstate.js.org/docs](https://xstate.js.org/docs)
- npm: [xstate](https://www.npmjs.com/package/xstate)

**Descripción:** Máquinas de estado y actores impulsados por eventos. Ideal para flujos de trabajo y lógica de larga duración. 🎬

**Análisis competitivo:**
Resuelve un problema distinto. No hay store mutable de propósito general, ni reactividad por proxies, ni una historia de JSON/diff/history como la de jods. Sigue siendo una herramienta interesante.

---

## ⚛️ React Hooks (`useState` / `useReducer`)

- GitHub: [facebook/react](https://github.com/facebook/react)
- Docs: [react.dev](https://react.dev)
- npm: [react](https://www.npmjs.com/package/react)

**Descripción:** El original. Estado local en componentes de función. A veces se añade context por encima. 🧂

**Análisis competitivo:**
Vale para necesidades locales, pero no escala a un estado de aplicación compartido, reactivo y serializable. Es demasiado DIY para los problemas que jods resuelve con `store` + `json` + suscripciones.

---

## 🧩 Preact Signals

- GitHub: [preactjs/signals](https://github.com/preactjs/signals)
- Docs: [Guía](https://preactjs.com/guide/v10/signals/)
- npm: [@preact/signals](https://www.npmjs.com/package/@preact/signals)

**Descripción:** Reactividad de UI de grano fino usando `.value`. Sorprendentemente potente. ⚡

**Análisis competitivo:**
Lo más cercano en espíritu a la capa de señales de jods, pero orientado a la UI, y `.value` resulta incómodo para grafos de objetos. jods envuelve proxies alrededor de las señales para que mutes objetos planos, y luego pone hooks de React/Preact (o web components) encima.

---

## 🔥 Svelte Stores / Runes

- GitHub: [sveltejs/svelte](https://github.com/sveltejs/svelte)
- Docs: [Declaraciones reactivas](https://svelte.dev/docs/svelte/stores)
- npm: [svelte](https://www.npmjs.com/package/svelte)

**Descripción:** Reactividad impulsada por el compilador. Sin virtual DOM. `store.subscribe()` o `$:` simplemente funciona. 🧙

**Análisis competitivo:**
Increíble dentro de Svelte, poco portable. jods lleva una ergonomía similar a JS plano (y a los frameworks que se apoyan en él) sin cambiar de ecosistema.

---

## 🌌 Recoil

- GitHub: [facebookexperimental/Recoil](https://github.com/facebookexperimental/Recoil)
- Docs: [recoiljs.org](https://recoiljs.org)
- npm: [recoil](https://www.npmjs.com/package/recoil)

**Descripción:** Átomos y selectores para estado global acotado. Buena DX, bueno para React. 🌱

**Análisis competitivo:**
Solo cliente. No es reactivo por dentro (sin proxies ni señales). jods es más amplio: señales + proxies, instantáneas, diff, history y streaming.

---

## 🧪 Jotai

- GitHub: [pmndrs/jotai](https://github.com/pmndrs/jotai)
- Docs: [jotai.org](https://jotai.org)
- npm: [jotai](https://www.npmjs.com/package/jotai)

**Descripción:** Estado atómico minúsculo para React. Hooks + átomos = felicidad. 🧬

**Análisis competitivo:**
Elegante, simple y amigable con React, pero sigue centrado en los átomos de React. jods es independiente de frameworks en el núcleo y añade `json()`, `diff()`, `jods/batch`, `jods/history` y `jods/stream`.

---

## 🧭 Effector

- GitHub: [effector/effector](https://github.com/effector/effector)
- Docs: [effector.dev](https://effector.dev)
- npm: [effector](https://www.npmjs.com/package/effector)

**Descripción:** Sistema de estado reactivo FP que usa eventos y stores. Ideal para lógica de negocio compleja. 🧠

**Análisis competitivo:**
Componible y potente, pero con un modelo mental más pesado (eventos, efectos, stores). Menos amigable para principiantes que la API de jods de "muta el objeto".

---

## 👁️‍🗨️ Valtio

- GitHub: [pmndrs/valtio](https://github.com/pmndrs/valtio)
- Docs: [valtio.dev](https://valtio.dev)
- npm: [valtio](https://www.npmjs.com/package/valtio)

**Descripción:** Estado reactivo vía proxies + `useSnapshot`. Seguimiento automático y API mínima. 🪞

**Análisis competitivo:**
A primera vista, lo más cercano a jods por dentro: ambos usan proxies y APIs de aspecto mutable. Las arquitecturas divergen de una forma importante:

Valtio construyó proxies **sin** un sistema interno de señales. Conecta una capa Proxy al modelo tradicional de rerender de React mediante **instantáneas** (`useSnapshot` / `useSyncExternalStore`). En cada mutación, Valtio recorre el árbol para producir una nueva instantánea inmutable con compartición estructural, y luego React rerenderiza cuando cambian las propiedades que leíste. Funciona bien, pero cada retoque puede asignar objetos intermedios de instantánea, un coste especialmente alto en árboles muy anidados o que se actualizan con rapidez.

jods combina **proxies con señales**: una mutación notifica a los suscriptores a través de un runtime reactivo de grano fino, sin regenerar una instantánea inmutable completa en cada cambio. Sigues teniendo `json()` cuando *quieres* una instantánea (serialización, SSR, depuración), más `diff()`, `jods/batch`, `jods/history` y `jods/stream` para el transporte. En resumen: Valtio es un traductor ingenioso de inmutabilidad para React; jods busca ser un verdadero runtime reactivo sobre el que puedes colgar hooks de React, Preact, integraciones de Remix o web components.

Nota sobre el ciclo de vida de provider/ref (de la [discusión sobre Valtio en #47](https://github.com/clamstew/jods/issues/47)): si el estado de Valtio vive en un ref de React bajo un provider, sobrevive al desmontaje de los hijos, pero se destruye cuando ese provider se desmonta. Una persistencia global de verdad sigue implicando declarar el proxy fuera del árbol. Los stores de jods son, por defecto, objetos planos a nivel de módulo (o con otro dueño), así que el ciclo de vida no queda atado a un provider de React salvo que tú lo elijas.

---

## 🧵 Hookstate

- GitHub: [avkonst/hookstate](https://github.com/avkonst/hookstate)
- Docs: [hookstate.js.org](https://hookstate.js.org)
- npm: [@hookstate/core](https://www.npmjs.com/package/@hookstate/core)

**Descripción:** `useState` extendido con reactividad, plugins y soporte global. 🛠️

**Análisis competitivo:**
Reactividad local a React potente; el soporte de plugins está bien. Pero es céntrico en React. jods mantiene el núcleo reactivo independiente de frameworks y añade instantáneas, diff, history y streaming como piezas de primera clase.

---

## 🔁 RxJS

- GitHub: [ReactiveX/rxjs](https://github.com/ReactiveX/rxjs)
- Docs: [rxjs.dev](https://rxjs.dev)
- npm: [rxjs](https://www.npmjs.com/package/rxjs)

**Descripción:** Observables para async y flujos de datos. Herramienta potente para eventos. 🧪

**Análisis competitivo:**
No es un store. No es reactivo por proxies. Excelente para streams. jods se solapa solo un poco vía `jods/stream`, que inyecta eventos externos en un store mutable: una historia de streaming más estrecha y centrada en el store, no un kit completo de observables.

---

## 🧠 Resumen

jods vive en un punto dulce:

- Reactividad por proxies respaldada por señales
- Stores declarativos y mutables (`store`, `computed`, más `jods/batch` opcional)
- Instantáneas y herramientas de cambio de primera clase (`json`, `diff`, `history`)
- Primitivas de transporte (`jods/stream`, más sync/persist)
- Un núcleo pequeño que puedes manejar desde React, Preact, Remix o [web components](./guides/web-components)

Ninguna otra biblioteca combina todo esto de la misma manera. Otras hacen bien algunas partes. jods busca hacerlas juntas, de forma intuitiva.

✨ jods no es solo otro envoltorio de señales ni otra lib de store. Es un runtime reactivo minúsculo con ergonomía nativa JSON, pensado para que compongas la capa de UI (hooks, frameworks o web components) encima sin reescribir tu modelo de estado.
