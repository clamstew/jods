---
sidebar_position: 6
---

# 🧬 Reactividad de grano fino

JODS usa un sistema reactivo basado en señales para ofrecer actualizaciones eficientes y de grano fino a los suscriptores. Esta optimización garantiza que los suscriptores solo se notifiquen cuando cambian los datos concretos de los que dependen.

## 🤔 Cómo funciona

A diferencia de muchas bibliotecas de gestión de estado que notifican a todos los suscriptores cuando cambia cualquier parte del estado, JODS sigue qué propiedades usa realmente cada suscriptor y solo dispara actualizaciones cuando cambian esas propiedades concretas.

### 📡 Arquitectura basada en señales

La implementación del store usa estos conceptos clave:

1. **Señales**: cada propiedad de tu store está respaldada por una señal (un par de funciones de lectura/escritura)
2. **Seguimiento de dependencias**: JODS sigue de forma automática qué propiedades se acceden durante una función suscriptora
3. **Notificaciones de grano fino**: las actualizaciones solo se disparan para los suscriptores que dependen de las propiedades que cambiaron

## 🚀 Beneficios

Este enfoque aporta varias ventajas:

- ✅ **Menos rerenderizados**: los componentes solo se vuelven a renderizar cuando cambian los datos que realmente usan
- ⚡ **Mejor rendimiento**: menos ciclos de actualización desperdiciados, sobre todo en aplicaciones más grandes
- 🪄 **Optimización automática**: no hace falta escribir funciones selector a mano; las dependencias se siguen de forma automática

## 🔄 Comportamiento de las suscripciones

Cuando te suscribes a un store, JODS usa un mecanismo automático de seguimiento de dependencias:

1. JODS ejecuta tu función suscriptora de inmediato, y de nuevo en cada notificación, para seguir qué propiedades se acceden
2. Notifica al suscriptor cuando cambian esas propiedades que se están siguiendo
3. Si tu suscriptor no accede a ninguna propiedad, se convierte en un suscriptor global que se notifica ante cualquier cambio, incluidas las **escrituras anidadas en su sitio** (por ejemplo `store.user.profile.theme = "dark"`). Los suscriptores que dependen de una clave raíz también se notifican cuando cambian datos anidados bajo esa clave.
4. Una lista de parámetros con un parámetro con nombre, incluido un parámetro desestructurado, un parámetro rest o un valor por defecto, marca un lector de instantáneas. Esos suscriptores reciben una instantánea plana segura para structuredClone, también después de escrituras anidadas.
5. Las escrituras anidadas mantienen la misma identidad de array u objeto en el store, en `getState()` y en las lecturas de `computed()` de esa clave. Después de `store.items.push(2)`, `store.items`, `getState().items` y `computed(() => store.items)()` son la misma referencia que antes de la escritura. Compara el contenido, o un campo como `length`, cuando una comprobación de referencia pretende detectar un cambio en su sitio. Un hijo con `React.memo` que recibe `state.items` y compara esa prop por referencia puede saltarse una actualización después de una escritura así.
6. Las lecturas de la lista de claves también se rastrean. `Object.keys()`, el operador spread, `for...in`, `in` y la lectura de una clave que aún no existe reciben el aviso cuando esa clave se añade o se elimina, tanto en el store como en objetos anidados.
7. Todos los suscriptores se ejecutan en cada escritura, y el primer error se lanza después. Si un suscriptor lanza un error, los demás se ejecutan igual, `json()` queda al día y el código que hizo la escritura recibe el error. Esto vale para asignaciones, métodos de array, `delete`, `setState()`, el setter de un `computed` y el final de un `batch()`.

### 🎯 Alcance del seguimiento de dependencias

Para `store.subscribe()`, las dependencias se **vuelven a seguir en cada notificación** (y en la llamada inicial). El callback se ejecuta bajo el suscriptor de seguimiento, se desconectan las suscripciones anteriores a señales y computed, y solo se registran de nuevo las claves y los computed leídos en esa ejecución. Las claves que empiezas a leer después de que una condición cambie reciben actualizaciones posteriores, y las claves que dejas de leer ya no notifican a ese suscriptor. (`computed()` también vuelve a seguir dependencias en cada recálculo.)

Si un suscriptor programa trabajo (por ejemplo con `queueMicrotask`) y **no** lee el proxy durante el propio callback de notificación, jods conserva el conjunto anterior de dependencias para que los pintados diferidos de UI sigan siendo de grano fino. `JodsElement` vuelve a seguir dependencias en cada pintado (también cuando sobrescribes `update()` para usar `requestAnimationFrame` y sigues llamando a `_paint()`), así que las lecturas condicionales en `render()` se mantienen de grano fino en uno o varios stores enlazados. En un `store` / `stores` declarado de forma explícita, `getState()` o `json()` durante `render()` deja ese store suscrito de forma global, también cuando `render()` lee además una clave concreta. En un store no declarado, `json()` / `getState()` por sí solos no hacen auto-suscripción.

```js
// Sigue `title` en cada ejecución. Cuando showDetails pasa a true, también se sigue `description`.
// Si showDetails vuelve a false, las escrituras posteriores de `description` ya no notifican a este suscriptor.
store.subscribe(() => {
  console.log("Siempre se muestra:", store.title);
  if (store.showDetails) {
    console.log("Solo cuando se muestran los detalles:", store.description);
  }
});
```

### 🗑️ Comportamiento al cancelar la suscripción

El método `subscribe` devuelve una función de cancelación que puedes llamar para dejar de recibir actualizaciones:

```js
const unsubscribe = store.subscribe((state) => {
  console.log("Contador:", state.count);
});

// Más tarde, cuando quieras dejar de recibir actualizaciones
unsubscribe();
```

Cuando llamas a la función de cancelación:

1. El suscriptor se elimina de inmediato de la lista de notificaciones
2. Todas las suscripciones a señales asociadas a este suscriptor se limpian correctamente
3. El suscriptor no se volverá a llamar nunca cuando cambien las propiedades
4. El uso de memoria se optimiza al quitar todas las referencias al suscriptor

Este comportamiento limpio de cancelación evita fugas de memoria o un comportamiento inesperado cuando se desmontan componentes o las suscripciones ya no hacen falta.

## 💡 Ejemplos

### 🟢 Ejemplo básico

```js
import { store } from "jods";

const appState = store({
  user: { name: "Pip" },
  theme: "light",
  counter: 0,
});

// Este suscriptor solo depende de counter
appState.subscribe((state) => {
  console.log("Contador:", state.counter);
});

// Este suscriptor solo depende de theme
appState.subscribe((state) => {
  console.log("Tema:", state.theme);
});

// Actualizar counter solo notifica al primer suscriptor
appState.counter++;

// Actualizar theme solo notifica al segundo suscriptor
appState.theme = "dark";
```

### ⚛️ Ejemplo de componente React

```jsx
import { store } from "jods";
import { useJods } from "jods/react";

// Crear un store con varias secciones
const appStore = store({
  user: { name: "Pip", role: "admin" },
  settings: { theme: "light", notifications: true },
  todos: [{ text: "Comprar leche", done: false }],
});

// El componente UserProfile solo se rerenderiza cuando cambian los datos de user
function UserProfile() {
  const state = useJods(appStore);
  console.log("Render de UserProfile");

  return <div>Usuario: {state.user.name}</div>;
}

// El componente SettingsPanel solo se rerenderiza cuando cambian settings
function SettingsPanel() {
  const state = useJods(appStore);
  console.log("Render de SettingsPanel");

  return (
    <div>
      <div>Tema: {state.settings.theme}</div>
      <button
        onClick={() =>
          (appStore.settings.theme =
            state.settings.theme === "light" ? "dark" : "light")
        }
      >
        Alternar tema
      </button>
    </div>
  );
}

// El componente TodoList solo se rerenderiza cuando cambian los todos
function TodoList() {
  const state = useJods(appStore);
  console.log("Render de TodoList");

  return (
    <div>
      <h3>Tareas:</h3>
      <ul>
        {state.todos.map((todo, i) => (
          <li key={i}>{todo.text}</li>
        ))}
      </ul>
      <button
        onClick={() =>
          appStore.todos.push({
            text: "Nueva tarea",
            done: false,
          })
        }
      >
        Añadir tarea
      </button>
    </div>
  );
}
```

## 🛠️ Implementación técnica

Por debajo, JODS implementa esta optimización combinando el Proxy de JavaScript y un sistema de seguimiento de dependencias:

1. Cuando un suscriptor se ejecuta, en la llamada inicial y en cada notificación posterior, JODS sigue qué propiedades se acceden
2. Esas dependencias se guardan en un mapa de ese suscriptor concreto y se reemplazan en cada ejecución
3. Cuando se actualizan propiedades, JODS solo notifica a los suscriptores que dependen en ese momento de esas propiedades

Este enfoque es similar a los sistemas de reactividad de frameworks modernos como Vue 3 y SolidJS, pero se empaqueta de forma independiente del framework y se siente como trabajar con objetos JavaScript planos.

## ⚖️ Comparación con otros enfoques

| Enfoque                   | Estrategia de actualización                                   | Rendimiento                         |
| ------------------------- | ------------------------------------------------------------- | ----------------------------------- |
| Redux                     | Notifica a todos los suscriptores; los componentes deben usar selectores | Requiere optimización manual |
| Zustand                   | Actualizaciones de todo el store; hacen falta funciones selector | Requiere optimización manual     |
| Signals (SolidJS, Preact) | Granularidad a nivel de propiedad                             | Actualizaciones automáticas de grano fino |
| JODS                      | Granularidad a nivel de propiedad con seguimiento automático  | Actualizaciones automáticas de grano fino |

## 👍 Buenas prácticas

Para sacar el máximo partido a la reactividad de grano fino de JODS:

1. **Mantén enfocadas las funciones suscriptoras**: accede solo a las propiedades que necesitas
2. **Estructura el estado de forma lógica**: agrupa los datos relacionados
3. **Usa valores calculados**: también siguen sus dependencias de forma automática

## 🌳 Anidamiento profundo y arrays

El seguimiento de grano fino de JODS funciona con propiedades y arrays muy anidados. Cuando accedes a una propiedad anidada o a un elemento de array, JODS sigue esa ruta concreta como dependencia.

```js
const store = createStore({
  nested: {
    deeply: {
      value: 42,
    },
  },
  items: [1, 2, 3],
});

// Esto solo sigue nested.deeply.value como dependencia
store.subscribe((state) => console.log(state.nested.deeply.value));

// Esto solo sigue items como dependencia
store.subscribe((state) => console.log(state.items.length));
```

Un `store.subscribe(fn)` plano que no lee una ruta anidada concreta (un suscriptor de todo el store / global) sigue notificándose cuando los datos anidados cambian en su sitio. jods propaga las escrituras anidadas a los suscriptores de la clave raíz sin clonar los objetos padre en cada escritura.
