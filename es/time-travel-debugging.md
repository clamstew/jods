# 🕰️ Deshacer y viajar en el tiempo

> `history()` registra los cambios de un store. Úsalo para botones de deshacer y rehacer, o para ver cada paso mientras depuras.

```js
import { store } from "jods";
import { history } from "jods/history";

const counter = store({ count: 0 });
const counterHistory = history(counter);

counter.count = 1;
counterHistory.flush();
counter.count = 2;

counterHistory.undo(); // count es 1
counterHistory.undo(); // count es 0
counterHistory.redo(); // count es 1
```

Ponle el nombre del store: `counter` y `counterHistory`. Con `counterStore`, quita `Store`.

## Botones de deshacer y rehacer {#undo}

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";

const note = store({ text: "" });
const noteHistory = history(note);

class NoteEditor extends JodsElement {
  render() {
    return html`
      <textarea
        .value=${note.text}
        @input=${event => note.text = event.target.value}
      ></textarea>
      <button
        ?disabled=${!noteHistory.canUndo}
        @click=${noteHistory.undo}
      >
        Undo
      </button>
      <button
        ?disabled=${!noteHistory.canRedo}
        @click=${noteHistory.redo}
      >
        Redo
      </button>
    `;
  }
}
NoteEditor.define("note-editor");
```

`render()` lee `canUndo` y `canRedo`, así que los botones se actualizan solos. Tras una escritura, `canUndo` ya es `true` si lo lees en el mismo turno. `render()` y `onUpdate` que lo siguen se ejecutan en el microtask que cierra el paso.

Desde la 4.6, los métodos también funcionan por separado, como en `@click=${noteHistory.undo}` o `const { undo, redo } = noteHistory`. Con una versión anterior, escribe `@click=${() => noteHistory.back()}`: `undo`, `redo`, `canUndo` y `canRedo` se llamaban `back`, `forward`, `canBack` y `canForward`.

Lee `canUndo`, `canRedo`, `currentIndex` y `length` de `noteHistory` cada vez. Una copia se queda anticuada sin dar error: el botón de deshacer seguiría desactivado. Para un contador de pasos, escribe `${noteHistory.currentIndex} / ${noteHistory.length}`.

En React o Preact, lee el store con el hook y escribe en el store:

```jsx
import { store } from "jods";
import { history } from "jods/history";
import { useJods } from "jods/react";

const counterStore = store({ count: 0 });
const counterHistory = history(counterStore);

function Counter() {
  const { count } = useJods(counterStore);
  return (
    <>
      <p>{count}</p>
      <button onClick={() => counterStore.count++}>Add</button>
      <button onClick={counterHistory.undo}>Undo</button>
    </>
  );
}
```

## ¿Qué es un paso? {#steps}

- **Un turno es un paso.** Las escrituras de un turno síncrono de JavaScript se agrupan en un solo paso de deshacer, cerrado en un microtask. Un manejador de clic que escribe dos veces es un solo Undo. Llama a `flush()` para cerrar un paso ahora y seguir escribiendo en uno nuevo. Usa `{ throttleMs }` para agrupar escrituras de varios turnos en un solo paso de deshacer. [`batch()`](https://jods.run/es/batch.md) es síncrono y solo retrasa las llamadas a los suscriptores del store hasta que vuelve el callback.
- **El texto que se escribe es un solo paso.** El paso termina tras una pausa de un segundo, o cuando se escribe cualquier otra cosa en el store: otro campo, un botón, otra pestaña, `jods/sync`. Borrar o pegar empieza un paso nuevo, para que deshacer pueda recuperar el texto. Una casilla, un control deslizante y una lista de opciones son un paso cada vez. Funciona cuando el manejador de `input` escribe en el store, no cuando lo hace más tarde un temporizador o una petición. Antes de la 4.7, cada letra es un paso.
- **Con `throttleMs: 300`,** todos los cambios en los 300 ms que siguen al primero son un solo paso. Va bien para valores que cambian solos, como una respuesta que llega por partes. El siguiente cambio empieza un paso nuevo.
- **`flush()` termina un paso ahora.** Seguir en el mismo campo empieza entonces uno nuevo.
- **Deshacer quita el último cambio del store,** también cuando vino de otra persona o de otra pestaña. Con `jods/persist/local`, lo que otra pestaña cambió a la vez es un solo paso. Con `jods/sync` pueden ser varios, uno por clave. Pon en stores distintos lo que no debe deshacerse junto.
- **Después de deshacer, un cambio nuevo borra los pasos para rehacer.**
- **Los valores `computed()` se adaptan.** Se vuelven a calcular con el estado restaurado.
- **Un `Date`, `Map` o `Set` lo sigue siendo** cuando lo sustituyes. Un cambio en un `Map` o `Set` no es un paso, tampoco cuando pones uno nuevo: para poder deshacerlo, usa listas y objetos simples. Los métodos añadidos y los valores calculados se quedan (sin pasos fantasma). Un valor calculado sustituido vuelve con `undo()`. El texto guardado que se convierte en un `Date` al cargar o hidratar no es un paso.

:::note Las mutaciones in situ de `Date` no se deshacen

Mutar un `Date` in situ no lo ve el store, así que no es un paso. A cambio, `undo()` devuelve el mismo objeto `Date`, como con un `Map`. Sustituye el `Date` para registrar un paso.

```js
import { task } from "./stores";

// Antes: el store no lo ve, así que no es un paso
task.due.setHours(9);

// Después: sustituye el Date para registrar un paso
const next = new Date(task.due);
next.setHours(9);
task.due = next;
```

:::

## Stores grandes {#large-stores}

Cada paso guarda solo lo que cambió en ese turno, no una copia completa del store. Por defecto `maxEntries` es 50, así que se conservan hasta 50 pasos de deshacer.

- Pon lo que se puede deshacer en un store pequeño propio. Así, deshacer no toca lo demás, como un menú abierto.
- Con `maxEntries` eliges más o menos pasos.
- Llama a `destroy()` cuando ya no necesites el historial.

¿También usas [`persist`](https://jods.run/es/state-persistence.md)? Llama primero a `persist()` y después a `history()`. Si no, deshacer puede volver a antes de que se cargaran tus datos.

## Solo en desarrollo {#only-in-development}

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
`${cartHistory.currentIndex} / ${cartHistory.length}`; // dónde estás / todos los pasos
cartHistory.undo(); // un paso atrás
cartHistory.travelTo(0); // el principio
cartHistory.travelTo(cartHistory.length); // el último paso
```

Para registrar cada cambio mientras trabajas, usa `onUpdate(cart, () => console.log(json(cart)))`.

La compilación de producción deja fuera todo el archivo, y `jods/history` con él. Eso solo funciona con `import()` dentro del `if`. Un `import` normal al principio del archivo siempre se incluye.

Todas las opciones y los miembros están en la [Referencia de la API](https://jods.run/es/api-reference.md#history).
