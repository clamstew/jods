---
sidebar_position: 5
---

# 🕰️ Depuración con viaje en el tiempo en jods

jods ofrece depuración con viaje en el tiempo a través de la entrada opcional `jods/history`. Importar `history()` activa el registro para que puedas moverte atrás y adelante entre instantáneas del store (incluido deshacer/rehacer en compilaciones de producción).

## 🔍 Entender la depuración con viaje en el tiempo

La depuración con viaje en el tiempo te permite:

1. Registrar cambios de estado a lo largo del tiempo
2. Inspeccionar una lista de entradas del historial
3. Saltar hacia atrás o hacia delante a cualquier índice registrado
4. Ver qué cambió entre estados (`diff` opcional en cada entrada)

Esto resulta especialmente valioso para:

- Depurar transiciones de estado complejas
- Implementar deshacer/rehacer
- Seguir las interacciones del usuario
- Entender la secuencia de eventos de tu aplicación

## 🛠️ Uso básico

### 📝 Crear un rastreador de historial

```js
import { store } from "jods";
import { history } from "jods/history";

const counter = store({ count: 0 });
const counterHistory = history(counter); // activo por defecto

counter.count = 1;
counter.count = 2;
counter.count = 3;

console.log(counterHistory.getCurrentIndex()); // 3
console.log(counterHistory.getEntries().length); // 4 (inicial + 3 cambios)
```

Usa el nombre del store más `History`: `counter` y `counterHistory`. Así todos ven a qué store pertenece. Con `counterStore`, quita `Store`.

### ⏳ Viajar en el tiempo

```js
counterHistory.travelTo(0);
console.log(counter.count); // 0

counterHistory.forward();
console.log(counter.count); // 1

counterHistory.back();
console.log(counter.count); // 0

// Ir a la última entrada registrada
const last = counterHistory.getEntries().length - 1;
counterHistory.travelTo(last);
```

## 🐞 Solo en desarrollo {#only-in-development}

`history()` también registra en producción, porque los botones de deshacer lo necesitan. Si solo lo quieres para depurar, ponlo en un archivo propio y carga ese archivo en desarrollo:

```js
// debug.js
import { history } from "jods/history";
import { cart } from "./stores.js";

window.cartHistory = history(cart);
```

```js
// main.js, al principio
if (import.meta.env.DEV) await import("./debug.js");
```

`import.meta.env.DEV` es de Vite. Con webpack y la mayoría de los demás bundlers, escribe `process.env.NODE_ENV !== "production"`. En Next.js, pon esa línea en `instrumentation-client.js`, porque `window` no existe en el servidor.

El historial empieza con el store tal como está cuando se carga `debug.js`.

Ahora puedes usarlo en la consola del navegador, y la página lo sigue:

```js
cartHistory.entries; // cada cambio, con su hora y su diff
cartHistory.back(); // un paso atrás
cartHistory.travelTo(0); // el principio
```

La compilación de producción deja fuera todo el archivo, y `jods/history` con él. Eso solo funciona con `import()` dentro del `if`. Un `import` normal al principio del archivo siempre se incluye.

## 🌐 Referencia de la API

Para la documentación completa de la API de jods, consulta la [📚 Referencia de la API](/api-reference).

### 🔄 `history(store, options?)`

Crea un rastreador de historial para el store indicado (`jods/history`).

#### ⚙️ Opciones

```typescript
interface HistoryOptions {
  maxEntries?: number; // Máximo de entradas a conservar (por defecto: 50)
  active?: boolean; // Registrar cambios (por defecto: true). Pasa false para desactivar.
  throttleMs?: number; // Agrupa mutaciones rápidas; <= 0, omitido o no finito registra de inmediato
  debug?: boolean; // Logs extra de depuración del historial (por defecto: false)
}
```

`active` vale **`true`** por defecto. Importar `jods/history` activa el registro en desarrollo y en producción. Pasa `{ active: false }` si quieres un rastreador que no haga nada.

`throttleMs` agrupa las mutaciones rápidas. Cuando se omite, es `<= 0` o no es finito, cada cambio se registra de inmediato. Cuando es `> 0`, las mutaciones dentro de la ventana comparten una entrada final que hace diff respecto a la última instantánea registrada. `back()`, `forward()`, `travelTo()` y `clear()` vacían primero una ventana pendiente. `destroy()` descarta cualquier temporizador pendiente para que no pueda escribir más tarde. Llama a `flush()` para terminar un paso antes, por ejemplo cuando un campo de texto pierde el foco.

#### 📊 Valor de retorno (`IHistory<T>`)

```typescript
interface HistoryEntry<T> {
  state: T;
  timestamp: number;
  diff?: DiffResult;
}

interface IHistory<T> {
  getEntries(): HistoryEntry<T>[];
  getCurrentIndex(): number;
  readonly entries: HistoryEntry<T>[];
  readonly currentIndex: number;
  readonly canBack: boolean;
  readonly canForward: boolean;
  travelTo(index: number): void;
  back(): void; // no-op al inicio del historial
  forward(): void; // no-op al final del historial
  flush(): void; // termina el paso actual ya
  clear(): void;
  destroy(): void; // cancelar la suscripción y liberar
}
```

`canBack`, `canForward`, `currentIndex` y `entries` son reactivos. Leerlos dentro de `JodsElement.render()`, `computed()` u `onUpdate()` rastrea la navegación del historial, incluidas las mutaciones del store que registran una entrada nueva, `back()`, `forward()`, `travelTo()` y `clear()`. Los valores se actualizan en el mismo turno que el cambio de historial. Un suscriptor del mismo store que lea `currentIndex`, `canBack` o `entries` durante esa escritura ve el estado de navegación confirmado una sola vez, también cuando el suscriptor se registró antes de `history()` o las escrituras corrieron dentro de `batch()`. `entries[currentIndex]` es la entrada en vivo de esa escritura. `entries` y `getEntries()` devuelven el array de entradas en vivo, no una instantánea.

## 💡 Ejemplos avanzados

### 📏 Limitar el tamaño del historial

```js
import { store } from "jods";
import { history } from "jods/history";

const drawing = store({
  /* muchos datos */
});
const drawingHistory = history(drawing, { maxEntries: 50 });
```

### ⏸️ Desactivar el registro

```js
import { store } from "jods";
import { history } from "jods/history";

const userStore = store({ name: "", email: "" });
const userHistory = history(userStore, { active: false });
// Las mutaciones no se registran hasta que creas una instancia de historial activa
```

### ⏱️ Limitar mutaciones rápidas

```js
import { store } from "jods";
import { history } from "jods/history";

const draft = store({ text: "" });
const draftHistory = history(draft, { throttleMs: 50 });

draft.text = "h";
draft.text = "he";
draft.text = "hello";
// Hasta que transcurre la ventana: solo se registra la instantánea inicial
// Después de 50 ms: una entrada final con text "hello"
```

### ↩️ Crear una función de deshacer/rehacer

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";

const note = store({ text: "" });
const noteHistory = history(note, {
  throttleMs: 300,
});

class NoteEditor extends JodsElement {
  render() {
    return html`
      <textarea
        .value=${note.text}
        @input=${(event) => (note.text = event.target.value)}
        @blur=${() => noteHistory.flush()}
      ></textarea>
      <button
        ?disabled=${!noteHistory.canBack}
        @click=${() => noteHistory.back()}
      >
        Undo
      </button>
      <button
        ?disabled=${!noteHistory.canForward}
        @click=${() => noteHistory.forward()}
      >
        Redo
      </button>
    `;
  }
}
NoteEditor.define("note-editor");
```

`render()` lee `canBack` y `canForward`, así que los botones siguen el historial por sí solos.

## 🔄 Cómo funciona

El helper `history()`:

1. Captura el estado inicial del store cuando `active` es true
2. Se suscribe a los cambios del store
3. Guarda instantáneas (con diffs opcionales) hasta `maxEntries`
4. Restaura instantáneas (incluidas las definiciones calculadas) al viajar en el tiempo
5. Sigue registrando ediciones posteriores tras el viaje en el tiempo, incluidos los stores con propiedades `computed()`

Tú sigues mutando el store proxy como de costumbre; el historial observa esas actualizaciones. Las escrituras anidadas in situ (`store.cards[0].title = "t1"`) y los mutadores de arrays (`push`, `pop`, `splice` y similares) registran cada uno una instantánea, igual que una asignación de nivel superior. Envuelve varias de esas escrituras en `batch()` cuando deban compartir un solo paso de deshacer.

## 🧠 Buenas prácticas

### 💾 Consideraciones de memoria

El historial conserva instantáneas del estado del store. Para stores grandes o actualizaciones muy frecuentes:

- Usa `maxEntries` para limitar la longitud
- Aplica el historial a stores concretos en lugar de a todo el árbol de la app
- Llama a `clear()` o `destroy()` cuando hayas terminado

### 🧩 Estado complejo

Los valores calculados se restauran a lo largo del viaje en el tiempo:

```js
import { store, computed, json } from "jods";
import { history } from "jods/history";

const user = store({
  firstName: "Ada",
  lastName: "Lovelace",
  visits: 0,
});

user.fullName = computed(
  () => `${user.firstName} ${user.lastName}`
);

const userHistory = history(user);

user.visits = 1;
user.lastName = "Byron";

userHistory.travelTo(0);
console.log(json(user));
// { firstName: "Ada", lastName: "Lovelace", visits: 0, fullName: "Ada Lovelace" }
```

### 🧰 Integración con frameworks

```jsx
import { store } from "jods";
import { history } from "jods/history";
import { useJods } from "jods/react";

const counterStore = store({ count: 0 });
export const counterHistory = history(counterStore);

function Counter() {
  const counter = useJods(counterStore);

  return (
    <div>
      <p>Cuenta: {counter.count}</p>
      <button
        onClick={() => {
          counter.count++;
        }}
      >
        Incrementar
      </button>
      <button onClick={() => counterHistory.back()}>Deshacer</button>
    </div>
  );
}
```
