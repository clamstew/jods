---
sidebar_position: 6
title: Depuración con viaje en el tiempo (versión antigua)
---

# Depuración con viaje en el tiempo 🕰️ 🔄 🐿️

jods incluye potentes capacidades de depuración con viaje en el tiempo que te permiten seguir los cambios de estado a lo largo del tiempo y saltar a estados anteriores. Esta función es muy valiosa para depurar cambios de estado complejos y entender cómo evoluciona el estado de tu aplicación.

## Uso básico 🚀

La función `history()` crea un rastreador de historial para un store, que registra todos los cambios de estado y proporciona métodos para viajar entre ellos:

```js
import { store, json } from "jods";
import { history } from "jods/history";

// Crear un store
const counter = store({ count: 0 });

// Crear un rastreador de historial
const counterHistory = history(counter);

// Hacer algunos cambios
counter.count = 1;
counter.count = 2;
counter.count = 3;

// Viajar al primer estado
counterHistory.travelTo(0);
console.log(json(counter)); // { count: 0 }

// Avanzar
counterHistory.forward();
console.log(json(counter)); // { count: 1 }

// Ir al estado más reciente
counterHistory.travelTo(counterHistory.getEntries().length - 1);
console.log(json(counter)); // { count: 3 }
```

## API de historial 📖

### `history(store, options?)` 🕰️

Crea un rastreador de historial para un store.

- **Parámetros**:

  - `store`: El store a seguir
  - `options` (opcional): Opciones de configuración
    - `maxEntries`: Número máximo de entradas de historial a conservar (por defecto: 50)
    - `active`: Si el seguimiento del historial está activo (por defecto: true en desarrollo, false en producción)

- **Devuelve**: Una instancia de History con los siguientes métodos:
  - `travelTo(index)` 🚗: Viajar a un punto concreto del historial
  - `back()` ⏮️: Retroceder un paso en el historial
  - `forward()` ⏭️: Avanzar un paso en el historial
  - `getEntries()` 📋: Obtener todas las entradas del historial
  - `getCurrentIndex()` 🔍: Obtener el índice actual del historial
  - `clear()` 🧹: Borrar todas las entradas del historial excepto la actual
  - `destroy()` 🗑️: Eliminar la suscripción a las actualizaciones del store

## Entradas del historial 📝

Cada entrada del historial contiene:

- `state` 📦: Una instantánea de todo el estado del store
- `timestamp` ⏱️: Cuándo ocurrió el cambio
- `diff` 🔄: Qué cambió respecto al estado anterior

```js
// Ejemplo de acceso a las entradas del historial
const entries = counterHistory.getEntries();
entries.forEach((entry, index) => {
  console.log(`Entrada ${index}:`);
  console.log(`Estado:`, entry.state);
  console.log(`Hora:`, new Date(entry.timestamp).toLocaleTimeString());
  if (entry.diff) {
    console.log(`Cambios:`, entry.diff);
  }
});
```

## Historial ramificado 🌲

Cuando viajas atrás en el tiempo y luego haces cambios, jods crea automáticamente una nueva rama del historial y descarta los estados futuros que ya no son relevantes:

```js
// Empezar con un contador sencillo
const counter = store({ count: 0 });
const counterHistory = history(counter);

// Hacer algunos cambios
counter.count = 10;
counter.count = 20;
counter.count = 30;

// Volver al primer cambio
counterHistory.travelTo(1); // count ahora es 10

// Hacer un cambio nuevo: esto crea una rama y descarta los estados futuros
counter.count = 15;

// El historial ahora contiene: [0, 10, 15] en lugar de [0, 10, 20, 30]
console.log(counterHistory.getEntries().map((entry) => entry.state.count));
```

## Integración con React ⚛️

Para aplicaciones React, jods proporciona un componente depurador que renderiza una UI para la depuración con viaje en el tiempo:

```jsx
import { store } from "jods";
import { useJods, createDebugger } from "jods/react";

// Crear un store
const appStore = store({ count: 0 });

// Crear un componente depurador
const AppDebugger = createDebugger(appStore, {
  position: "bottom", // o 'right'
  showDiff: true,
  maxEntries: 50,
});

function App() {
  const state = useJods(appStore);

  return (
    <div>
      <h1>Cuenta: {state.count}</h1>
      <button onClick={() => state.count++}>Incrementar</button>

      {/* Añadir el componente depurador (solo se incluye en desarrollo) */}
      <AppDebugger />
    </div>
  );
}
```

El componente depurador es solo para desarrollo y no añade sobrecarga en las compilaciones de producción.

## Ejemplo completo 🦆

Aquí tienes un ejemplo más completo de uso del historial para depurar:

```js
import { store, json, onUpdate, computed } from "jods";
import { history } from "jods/history";

// Crear un store de lista de tareas
const todos = store({
  items: [],
  filter: "all",
});

// Añadir una propiedad calculada
todos.activeCount = computed(
  () => todos.items.filter((item) => !item.completed).length
);

// Crear un rastreador de historial
const todosHistory = history(todos);

// Registrar los cambios a medida que ocurren
onUpdate(todos, (state) => {
  console.log("Estado actualizado:", json(state));
});

// Añadir algunas tareas
function addTodo(text) {
  todos.items.push({
    id: Date.now(),
    text,
    completed: false,
  });
}

addTodo("Aprender jods");
addTodo("Construir una app");
addTodo("Dominar el viaje en el tiempo");

// Completar una tarea
todos.items[1].completed = true;

// Inspeccionar el historial
console.log(`El historial tiene ${todosHistory.getEntries().length} entradas`);

// Volver a antes de añadir la segunda tarea
todosHistory.travelTo(1);
console.log("Viaje hacia atrás:", json(todos));

// Ahora añadir una tarea distinta: esto crea una nueva línea temporal
addTodo("Tarea alternativa");
console.log("Nueva rama:", json(todos));
```

## Buenas prácticas ✅

- 🔬 Usa el seguimiento del historial solo en desarrollo o en escenarios de depuración
- 📊 Establece un valor razonable de `maxEntries` para evitar problemas de memoria
- 🧹 Llama a `destroy()` cuando hayas terminado con un rastreador de historial para evitar fugas de memoria
- 🔍 Usa la propiedad `diff` para entender qué cambió entre estados
