---
sidebar_position: 1
title: Sincronizar un store
description: Mantén un store igual en varios navegadores, pestañas o dispositivos
---

# Sincronizar un store

`jods/sync` envía los cambios de un store por un socket y aplica los cambios que llegan. Solo envía lo que cambió.

```js
import { store } from "jods";
import { sync } from "jods/sync";

const board = store({ tasks: [], title: "Acorns" });
const socket = new WebSocket("wss://example.com/board");

const stop = sync(socket, board);
```

El otro lado puede ser otro navegador con el mismo código, con un servidor que reenvía cada mensaje a los demás.

## Entre pestañas

No necesita servidor:

```js
import { syncWithBroadcastChannel } from "jods/sync";

const stop = syncWithBroadcastChannel(board, "board");
```

## En React o Preact

Conecta en un efecto y detén la sincronización cuando el componente desaparezca:

```jsx
import { useEffect } from "react"; // or "preact/hooks"
import { useJods } from "jods/react"; // or "jods/preact"
import { sync } from "jods/sync";
import { board } from "./board";

export function Board() {
  const { tasks } = useJods(board);

  useEffect(() => {
    const socket = new WebSocket("wss://example.com/board");
    const stop = sync(socket, board);
    return () => {
      stop();
      socket.close();
    };
  }, []);

  return <ul>{tasks.map(task => <li key={task.id}>{task.text}</li>)}</ul>;
}
```

En Remix y React Router el código es el mismo. Los efectos solo se ejecutan en el navegador, así que el servidor nunca abre un socket.

## En un Web Component

```js
class TaskBoard extends JodsElement {
  onconnect() {
    const socket = new WebSocket("wss://example.com/board");
    const stop = sync(socket, board);
    // La señal termina cuando el elemento sale de la página
    this.signal.addEventListener("abort", () => {
      stop();
      socket.close();
    });
  }
  render() {
    return html`<ul>
      ${board.tasks.map(task => html`<li key=${task.id}>${task.text}</li>`)}
    </ul>`;
  }
}
TaskBoard.define("task-board");
```

## Elige qué se puede compartir

Indica las claves que se pueden enviar y recibir. Lo demás se queda en local:

```js
import { protect } from "jods/sync/protect";

sync(socket, board, {
  protect: protect({ allowKeys: ["tasks", "title"] }),
});
```

`allowPaths` hace lo mismo con valores anidados. Comprueba los datos que llegan con `validateSchema`. Tu servidor también debe comprobar quién puede leer y cambiar cada cosa, porque cualquiera puede enviarle un mensaje.

## Muestra la conexión

Guarda el estado en su propio store, para que no se sincronice también:

```js
const connection = store({ status: "disconnected" });

sync(socket, board, {
  onConnectionStatusChange: status => {
    connection.status = status;
  },
  onError: error => console.error(error),
});
```

## Cuando se pierde la conexión

Los cambios hechos con el socket cerrado se envían cuando se abre de nuevo. Un `WebSocket` del navegador no se reabre solo. Usa un socket que sí lo haga, como el paquete `reconnecting-websocket`, y pásalo a `sync` de la misma forma.

## Cuando dos personas cambian el mismo valor

jods no combina textos ni resuelve conflictos. Gana el último cambio en llegar, y dos personas que escriben a la vez pueden quedarse cada una con el valor de la otra. Si eso importa para el mismo campo o texto, o para ediciones sin conexión que deben fusionarse, usa [Yjs con Jods](../guides/yjs-crdt.md). O deja que un servidor guarde el estado final y lo envíe a todos.

## Otros transportes

Sirve cualquier cosa que envíe texto y entregue eventos `message`. Por ejemplo, un shared worker:

```js
const port = worker.port; // from new SharedWorker("board.js")
port.start();

sync(
  {
    send: message => port.postMessage(message),
    addEventListener: (type, fn) => port.addEventListener(type, fn),
    removeEventListener: (type, fn) => port.removeEventListener(type, fn),
  },
  board
);
```

Consulta la [Referencia de la API de sync](./api-reference.md) para ver todas las opciones. Para enviar con menos frecuencia, ajusta `throttleMs`; por defecto es 100.
